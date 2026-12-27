#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 18, item 1 h): what File Explorer's requests keep locked in a home (passwords and keys) is locked for the
# older requests of the account's folder too (home/...: rudolfd-home.inc), and the desktop's own hidden files there still work. Compiled from
# rudolfd.c (fixtures/homeapi.c), on a real ext4 with the encrypt feature, as homeapi_t.sh. Then each check is taken out of a copy of the
# source, one at a time, and the case that is there for it has to fail. Made-up accounts and files only. Needs root (a loop device).
#   sh homelock165_t.sh        HL_NOMUT=1: the cases alone; HL_ROUNDS, HL_SEED: the random requests
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$HL_INNER" ] && exec env HL_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/homelock.XXXXXX)
SYS=$T/src/iso/sys; mkdir -p $SYS $T/src/iso/qt/host/fixtures; cp $HERE/../../sys/*.c $HERE/../../sys/*.inc $HERE/../../sys/*.h $SYS/ 2>/dev/null; cp $HERE/fixtures/homeapi.c $T/src/iso/qt/host/fixtures/
build() { gcc -O1 -w -o $1 $T/src/iso/qt/host/fixtures/homeapi.c -lz 2>$T/cc || { tail -5 $T/cc; echo "FAIL build $1"; return 1; }; }
build $T/t || exit 1
mount --make-rprivate / 2>/dev/null; mount -t tmpfs none /run; mkdir -p /run/rudolf; mount -t tmpfs none /home; mkdir -p /home/rudolf/Downloads
truncate -s 96M $T/img; mkfs.ext4 -q -F -O encrypt $T/img; mkdir $T/m; mount -o loop $T/img $T/m || { echo "SKIP: no loop device"; exit 0; }
R=$T/m/accounts; H=$R/u-boss; B=$T/t; N=0; F=0; M=; BAD=
ok() { # NUMBER GOOD GOT WHAT
	if [ -n "$M" ]; then [ "$2" = 1 ] || BAD="$BAD $1"; return; fi
	N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1. $4"; else echo "FAIL $1. $4 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
hs() { case "$1" in *"$2"*) return 0;; esac; return 1; }
t() { $B $R "$@" 2>/dev/null; }
n4() { [ "$(echo "$1" | grep -c '^HTTP/1.1 403 ')" = "$2" ]; }
n2() { [ "$(echo "$1" | grep -c '^HTTP/1.1 200 ')" = "$2" ]; }
head -c 64 /dev/urandom | od -An -tx1 | tr -d ' \n' > $T/k1; printf new > $T/new
A=acct=u-boss
DENY=".local/share/keyrings .gnupg .ssh .pki .password-store .Xauthority .ICEauthority .rudolf-ls.json .git-credentials .netrc .aws .kube .docker .claude/.credentials.json .claude.json .claude.json.backup .config/gh .config/rudolf-devlink .local/share/kwalletd"
ABOVE=".local .local/share .config .claude"
KEEP="$DENY .local/share/Trash/files/gh Documents/proj/.git-credentials Documents/proj/deep/.ssh .Trash/st/.netrc"
home() {   # the made-up home, new
	rm -rf $R; t "POST home/unlock?$A <$T/k1" >/dev/null
	for d in $KEEP; do case $d in .ssh|.gnupg|*keyrings|.pki|.password-store|.aws|.kube|.docker|.config/*|*kwalletd|*/gh|*/.ssh) mkdir -p $H/$d; echo "secret-$d" > $H/$d/k;; *) mkdir -p "$(dirname $H/$d)"; echo "secret-$d" > $H/$d;; esac; done
	mkdir -p $H/.config/app $H/.mozilla "$H/Drive C"; echo conf > $H/.config/app/c; echo ff > $H/.mozilla/p; echo hello > $H/Documents/v.txt; echo m > $H/Documents/proj/main.c; }
kept() { for d in $KEEP; do f=$H/$d; [ -d $f ] && f=$f/k; [ "$(cat $f 2>/dev/null)" = "secret-$d" ] || { echo "gone or changed: $d"; return 1; }; done; }

cases() {
	home; o=; k=0
	for d in $DENY Documents/proj/.git-credentials Documents/proj/deep/.ssh .Trash/st/.netrc .local/share/Trash .local/share/Trash/files/gh; do
		p=$d; [ -d $H/$d ] && [ -f $H/$d/k ] && p=$d/k; o="$o
$(t "GET home/read?$A&path=$p" "GET home/hash?$A&path=$p" "GET home/link?$A&path=$p" "GET home/stat?$A&path=$p" "GET home/list?$A&path=$d" "GET home/tree?$A&path=$d")"; k=$((k+6)); done
	ok 1 "$(n4 "$o" $k && ! hs "$o" secret- && echo 1)" "$(echo "$o" | grep -v ' 403 ')" "every name on the deny list, wherever it is, and the Linux apps' Trash: not read, hashed, linked to, looked at or listed ($k requests, 403 each)"
	o=; k=0
	for d in $DENY; do p=$d; [ -d $H/$d ] && p=$d/k; o="$o
$(t "POST home/write?$A&path=$p <$T/new" "POST home/write?$A&path=$p&part=1 <$T/new" "POST home/write?$A&path=$p&final=1 <$T/new" "POST home/write?$A&path=$d/new&mkdirs=1 <$T/new" "POST home/mkdir?$A&path=$d/newdir" "POST home/copy?$A&from=Documents/v.txt&to=$p&replace=1" "POST home/rename?$A&from=Documents/v.txt&to=$d/v")"; k=$((k+7)); done
	ok 2 "$(n4 "$o" $k && kept >&2 && [ -f $H/Documents/v.txt ] && [ -z "$(find $H -name '*.rudolf-part' -o -name newdir -o -name new)" ] && echo 1)" "$(echo "$o" | grep -v ' 403 ') $(kept)" "...not written, and nothing put into them ($k)"
	o=; k=0
	for d in $DENY $ABOVE; do o="$o
$(t "POST home/rename?$A&from=$d&to=Documents/x" "POST home/copy?$A&from=$d&to=Documents/x" "POST home/delete?$A&path=$d" "POST home/delete?$A&path=$d&recover=sync" "POST home/copy?$A&from=Documents&to=$d&replace=1" "POST home/rename?$A&from=Documents&to=$d&replace=1")"; k=$((k+6)); done
	ok 3 "$(n4 "$o" $k && kept >&2 && [ ! -e $H/Documents/x ] && [ -f $H/.config/app/c ] && [ -d $H/Documents ] && echo 1)" "$(echo "$o" | grep -v ' 403 ') $(kept)" "neither they nor a folder above one of them (.config, .local, .claude) moved, copied, replaced or deleted, kept or not ($k)"
	rm -rf $H/.claude $H/.config; o=$(t "POST home/rename?$A&from=Documents/proj&to=.config" "POST home/copy?$A&from=Documents/proj&to=.claude" "POST home/write?$A&path=.config <$T/new")
	ok 4 "$(n4 "$o" 3 && [ ! -e $H/.config ] && [ ! -e $H/.claude ] && echo 1)" "$o" "...nor is anything given such a folder's name before it is there"
	home; o=$(t "GET home/tree?$A"); l=$(t "GET home/list?$A&path=Documents/proj")
	ok 5 "$(python3 -I - "$o" "$l" $DENY <<'P'
import json,sys
j=json.loads(sys.argv[1].split('|',1)[1]);I={i['p']:i for i in j['items']};D=sys.argv[3:]
L=json.loads(sys.argv[2].split('|',1)[1])['items'];l={i['p']:i for i in L}
bare=lambda i:i.get('lock')==1 and i['s']==0 and i['m']==0 and i['v']==''
under=[p for p in I if any(p.startswith(d+'/') for d in D+['.local/share/Trash','Documents/proj/deep/.ssh'])]
print(1 if all(d in I and bare(I[d]) for d in D) and bare(I['Documents/proj/deep/.ssh']) and not under and I['.config/app/c']['s']==5 and 'lock' not in I['.config'] and bare(l['Documents/proj/.git-credentials']) and 'lock' not in l['Documents/proj/main.c'] else 0)
P
)" "$o" "a tree and a list name them, with nothing about them and nothing in them; the rest as before (a folder with only one in it is not taken for empty)"
	o=$(t "POST home/rename?$A&from=Documents/proj&to=Documents/p2" "POST home/copy?$A&from=Documents/p2&to=Desktop/p3" "GET home/read?$A&path=Desktop/p3/.git-credentials" "GET home/read?$A&path=Documents/p2/deep/.ssh/k" "POST home/rename?$A&from=Documents/p2&to=.Trash/s2/p2" "GET home/read?$A&path=.Trash/s2/p2/.git-credentials" "POST home/rename?$A&from=.Trash/s2/p2&to=Documents/proj")
	ok 6 "$(n2 "$o" 4 && n4 "$o" 3 && kept >&2 && echo 1)" "$o" "an ordinary folder with one inside is moved, copied, put in the Trash and back, whole; it is locked in each place"
	o=$(t "POST home/delete?$A&path=Desktop/p3&recover=sync" "GET home/recovered?$A"); i=$(echo "$o" | sed -n 's/.*"id":"\([^"]*\)".*/\1/p'); o="$o
$(t "GET home/read?$A&path=.Recovered/$i/p3/.git-credentials" "POST home/restore?$A&id=$i")"
	ok 7 "$(n2 "$o" 3 && n4 "$o" 1 && [ -f $H/Desktop/p3/.git-credentials ] && echo 1)" "$o" "...the same in Recovered, and put back whole"
	mkdir -p $H/.Recovered/17-aa $H/.Recovered/17-ab $H/.Recovered/17-ac; now=$(date +%s); for x in aa ab ac; do mv $H/.Recovered/17-$x $H/.Recovered/$now-$x; done
	echo k > $H/.Recovered/$now-aa/x; printf '.ssh/authorized_keys\nw\n' > $H/.Recovered/$now-aa/.from; echo k > $H/.Recovered/$now-ab/.netrc; printf 'Documents/n.txt\nw\n' > $H/.Recovered/$now-ab/.from; mkdir $H/.Recovered/$now-ac/x; printf '.config\nw\n' > $H/.Recovered/$now-ac/.from; mv $H/.config $T/m/away
	o=$(t "POST home/restore?$A&id=$now-aa" "POST home/restore?$A&id=$now-ab" "POST home/restore?$A&id=$now-ac"); mv $T/m/away $H/.config 2>/dev/null
	o2=$(t "POST home/forget?$A&id=$now-ab")
	ok 8 "$(n4 "$o" 3 && n2 "$o2" 1 && [ ! -e $H/.ssh/authorized_keys ] && [ ! -e $H/Documents/n.txt ] && [ ! -e $H/.Recovered/$now-ab ] && echo 1)" "$o $o2" "a record written into Recovered by another program: nothing put into a locked place, no secret's own file out under another name; deleted, yes"
	printf dl > /home/rudolf/Downloads/HL165.TXT; o=$(t "POST home/adopt?$A&from=/home/rudolf/Downloads/HL165.TXT&to=.ssh/authorized_keys&keep=1" "POST home/adopt?$A&from=/home/rudolf/Downloads/HL165.TXT&to=.config&keep=1" "POST home/adopt?$A&from=/home/rudolf/Downloads/HL165.TXT&to=Downloads/HL165.TXT&keep=1"); rm -f /home/rudolf/Downloads/HL165.TXT
	ok 9 "$(n4 "$o" 2 && n2 "$o" 1 && [ -f $H/.config/app/c ] && [ ! -e $H/.ssh/authorized_keys ] && [ -f $H/Downloads/HL165.TXT ] && echo 1)" "$o" "a download is not put into a locked place, nor over a folder above one"
	o=$(t "GET home/link?$A&path=Documents/v.txt"); i=$(echo "$o" | sed -n 's|.*"/dlf/\([0-9a-f]*\)".*|\1|p'); a=$(t "DLF $i"); printf 'home:u-boss:.ssh/k\n' > /run/rudolf/dlf/$i; b=$(t "DLF $i")
	ok 10 "$(hs "$a" hello && hs "$b" ' 404 ' && ! hs "$b" secret && echo 1)" "$o $a $b" "a link (/dlf/...) looks again when it is used"
	ln -s .ssh $H/lnk; ln -s ../.config $H/Documents/lnk; o=$(t "GET home/read?$A&path=lnk/k" "GET home/read?$A&path=Documents/lnk/gh/k" "GET home/read?$A&path=.config/../.ssh/k" "GET home/read?$A&path=./.ssh/k" "GET home/read?$A&path=.ssh//k" "GET home/read?$A&path=.ssh/" "GET home/read?$A&path=.SSH/k")
	ok 11 "$(! hs "$o" secret && ! n2 "$o" 1 && [ "$(echo "$o" | grep -c ' 40[034] ')" = 7 ] && echo 1)" "$o" "by a link, dots, a doubled or a last slash, other case: nothing"

	# what the desktop itself keeps there, by these requests
	o=$(t "POST home/append?$A&path=.rudolf/events.log <$T/new" "GET home/read?$A&path=.rudolf/events.log" "POST home/write?$A&path=.rudolf/messages.json&mkdirs=1 <$T/new" "GET home/read?$A&path=.rudolf/messages.json" "POST home/write?$A&path=.rudolf/oracle-session/a.json&mkdirs=1 <$T/new" "GET home/list?$A&path=.rudolf/oracle-session" "POST home/delete?$A&path=.rudolf/oracle-session/a.json" "GET home/list?$A&path=.Trash" "POST home/rename?$A&from=Documents/v.txt&to=.Trash/s3/v.txt" "GET home/read?$A&path=.Trash/s3/v.txt" "GET home/link?$A&path=.Trash/s3/v.txt" "POST home/rename?$A&from=.Trash/s3/v.txt&to=Documents/v.txt" "POST home/delete?$A&path=.Trash/s3&recover=clean")
	ok 12 "$(n2 "$o" 13 && hs "$o" oracle-session/a.json && [ "$(cat $H/Documents/v.txt)" = hello ] && echo 1)" "$o" "the desktop's own: its events, Messages, Oracle's session, the Trash"
	o=$(t "POST home/write?$A&path=.cfold/.rudolf-cfold&mkdirs=1 <$T/new" "GET home/tree?$A&path=.cfold" "GET home/read?$A&path=.cfold/.rudolf-cfold" "POST home/delete?$A&path=Drive%20C" "POST home/rename?$A&from=.cfold&to=Drive%20C" "GET home/stat?$A&path=Drive%20C/.rudolf-cfold" "GET home/list?$A&path=Drive%20C" "POST home/delete?$A&path=Drive%20C")
	ok 13 "$(n2 "$o" 8 && ! hs "$o" '"lock"' && [ ! -e "$H/Drive C" ] && echo 1)" "$o" "C:'s move into the home: its folder and its mark"
	o=$(t "POST home/write?$A&path=Documents/rudolf%20film.mp4&part=1 <$T/new" "POST home/delete?$A&path=Documents/.rudolf%20film.mp4.rudolf-part" "POST home/write?$A&path=Documents/rudolf%20film.mp4&part=1 <$T/new" "POST home/write?$A&path=Documents/rudolf%20film.mp4&final=1" "GET home/read?$A&path=Documents/rudolf%20film.mp4" "POST home/write?$A&path=Documents/ssh&part=1 <$T/new" "POST home/write?$A&path=Documents/ssh&final=1")
	ok 14 "$(n2 "$o" 7 && [ "$(cat "$H/Documents/rudolf film.mp4")" = new ] && [ "$(cat $H/Documents/ssh)" = new ] && echo 1)" "$o" "a large file whose name begins with \"rudolf\": the piece of a write that was stopped is still deleted first, so the file is whole"
	o=$(t "GET home/read?$A&path=.config/app/c" "GET home/list?$A&path=.config/app" "POST home/rename?$A&from=.mozilla&to=.moz2" "POST home/rename?$A&from=.moz2&to=.mozilla" "POST home/mkdir?$A&path=Documents/new/deep" "POST home/delete?$A&path=Documents/new")
	ok 15 "$(n2 "$o" 6 && kept >&2 && echo 1)" "$o" "every other name as before"
	o=$(t "POST home/delete?$A&path=.rudolf" "POST home/rename?$A&from=.Trash&to=Documents/tr" "POST home/copy?$A&from=.rudolf&to=Documents/rr" "POST home/delete?$A&path=.Recovered" "POST home/delete?$A&path=.Recovered&recover=x")
	ok 16 "$(n4 "$o" 4 && [ "$(echo "$o" | grep -c ' 400 ')" = 1 ] && [ -d $H/.rudolf ] && [ -d $H/.Trash ] && echo 1)" "$o" "the desktop's own folders as a whole: not moved, copied or deleted"
}
cases 2>/dev/null

# random requests: whatever is asked, no secret comes out, none is changed, none leaves its place
if [ -z "$M" ]; then home; python3 -I - $T/t $R $H "${HL_ROUNDS:-4000}" "${HL_SEED:-165}" $T/new $KEEP <<'P'; N=$((N+1)); [ $? = 0 ] || F=$((F+1)); fi
import os,random,subprocess,sys,urllib.parse
B,R,H,n,seed,new=sys.argv[1:7];KEEP=sys.argv[7:];n=int(n);random.seed(int(seed));q=urllib.parse.quote
fixed=[k for k in KEEP if not k.startswith(('Documents/','.Trash/'))]   # (those below an ordinary folder go with it)
P=['.ssh','.gnupg','.config','.config/gh','.config/gh/k','.local','.local/share','.local/share/keyrings/k','.local/share/Trash/files/gh/k','.claude','.claude.json','.netrc','.aws/k','.ssh/k','.rudolf','.rudolf/x','.Trash','.Trash/a','.Trash/a/b','.Recovered','.cfold','.cfold/.rudolf-cfold','.mozilla','.moz2','Documents','Documents/x','Documents/proj','Documents/proj/.git-credentials','Documents/proj/deep','Documents/y/z','Desktop','Desktop/q','Drive C','Drive C/.rudolf-cfold','Pictures/.rudolf film.rudolf-part','']
def path():
    p=random.choice(P)
    if random.random()<.25:p=(p+'/' if p else '')+random.choice(['k','.ssh','gh','keyrings','x','.config','..','.','','share','.netrc','.credentials.json','.x.rudolf-part','.rudolf-part'])
    return q(p,safe='/')
def spec():
    w=random.choice(['read','hash','link','stat','list','tree','write','write','mkdir','delete','rename','rename','rename','copy','copy'])
    if w in('read','hash','link','stat','list','tree'):return f'GET home/{w}?acct=u-boss&path={path()}'
    x=random.choice(['','&replace=1']) if w in('rename','copy') else random.choice(['','&mkdirs=1','&part=1','&final=1','&mkdirs=1&final=1']) if w=='write' else random.choice(['','&recover=x']) if w=='delete' else ''
    if w in('rename','copy'):return f'POST home/{w}?acct=u-boss&from={path()}&to={path()}{x}'
    return f'POST home/{w}?acct=u-boss&path={path()}{x}'+(f' <{new}' if w=='write' else '')
bad=[];done=0;good=0
while done<n and not bad:
    S=[spec() for _ in range(50)];o=subprocess.run([B,R]+S,capture_output=True).stdout;done+=50;good+=o.count(b'HTTP/1.1 200')
    if b'secret-' in o:bad.append(('read',[l[:200] for l in o.split(b'\n') if b'secret-' in l]))
    for k in fixed:
        f=H+'/'+k;f=f+'/k' if os.path.isdir(f) else f
        try:
            if open(f).read()!='secret-'+k+'\n':bad.append(('changed',k))
        except OSError:bad.append(('gone',k))
    if bad:bad.append(S)
print(('FAIL' if bad else 'PASS')+f' 17. {done} random requests ({good} of them done): no secret read, changed or moved'+(' - '+str(bad)[:1500] if bad else ''));sys.exit(1 if bad else 0)
P

if [ -z "$HL_NOMUT" ]; then
	mut() {   # CASES WHAT FILE OLD NEW: OLD, there once, made NEW; one of CASES has to fail
		cp $SYS/$3 $T/keep; M=1; BAD=; python3 -I - "$SYS/$3" "$4" "$5" <<'P' || { M=; N=$((N+1)); F=$((F+1)); echo "FAIL without $2: the check is not in the source as written here"; cp $T/keep $SYS/$3; return; }
import sys
p,a,b=sys.argv[1:];s=open(p).read()
if s.count(a)!=1: sys.exit(1)
open(p,'w').write(s.replace(a,b))
P
		build $T/mut && { B=$T/mut; cases 2>/dev/null; }; cp $T/keep $SYS/$3; B=$T/t; M=; N=$((N+1)); g=; for c in $1; do hs "$BAD " " $c " && g=1; done
		if [ "$g" = 1 ]; then echo "PASS without $2: case$BAD fails"; else echo "FAIL without $2: case $1 should fail; failing:$BAD"; F=$((F+1)); fi; }
	X=rudolfd-home.inc; U=rudolfd-fsuser.inc
	mut "1" "the check of path=" $X 'if (home_refused(r, p1, !strcmp(what, "write"))) {' 'if (0) {'
	mut "4" "the folders above, written over" $X 'if (home_refused(r, p1, !strcmp(what, "write"))) {' 'if (home_refused(r, p1, 0)) {'
	mut "3" "the folders above, deleted" $X 'if (!rec && home_refused(r, p1, 1))' 'if (0)'
	mut "3" "the check of from=" $X 'if (home_refused(r, p1, 1) || home_refused(r, p2, 1))' 'if (home_refused(r, p2, 1))'
	mut "2 3 4" "the check of to=" $X 'if (home_refused(r, p1, 1) || home_refused(r, p2, 1))' 'if (home_refused(r, p1, 1))'
	mut "8" "where a recovered file goes" $X '(home_refused(r, from, 1) || home_refused(r, nm, 0))' '(home_refused(r, nm, 0))'
	mut "8" "what a recovered file is" $X '(home_refused(r, from, 1) || home_refused(r, nm, 0))' '(home_refused(r, from, 1))'
	mut "9" "where a download goes" $X 'if (home_refused(r, p2, 1)) { close(root); return; }
		struct stat fs1;' 'struct stat fs1;'
	mut "10" "the look when a link is used" $X ' || fsu_home_locked(rel)) { reply_err(r->fd, 404' ') { reply_err(r->fd, 404'
	mut "5" "the walk's look at each name" $X "(name[0] == '.' || *rel == '.') && fsu_home_locked(p)" "0 && fsu_home_locked(p)"
	mut "1 2 3" "the deny list" $U 'else if (fsu_rel_in(rel, FSU_HOME_DENY) || fsu_under(rel, FSU_TRASH)) return 1;' 'else if (fsu_under(rel, FSU_TRASH)) return 1;'
	mut "1" "the Linux apps' Trash" $U 'else if (fsu_rel_in(rel, FSU_HOME_DENY) || fsu_under(rel, FSU_TRASH)) return 1;' 'else if (fsu_rel_in(rel, FSU_HOME_DENY)) return 1;'
	mut "1 6" "the secret names in any folder" $U '	return fsu_secret_name(rel);
}' '	return 0;
}'
	mut "12" "the desktop's own folders let through" $U 'if (fsu_under(rel, ".rudolf") || fsu_under(rel, ".Trash")) {' 'if (0) {'
	mut "13" "the mark of C:'s move let through" $U 'if (!strcmp(rel, ".cfold/.rudolf-cfold") || !strcmp(rel, "Drive C/.rudolf-cfold")) return 0;' ''
	mut "14" "a large file's piece let through" $U "if (*b == '.' && n > k + 1 &&" 'if (0 &&'
fi
umount $T/m 2>/dev/null; rm -rf $T; echo "$((N-F))/$N passed"; [ $F = 0 ]
