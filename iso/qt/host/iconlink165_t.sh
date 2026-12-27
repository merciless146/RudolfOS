#!/bin/sh
# 1.6.5: rudolfd gives the page a program's icon (debian/icon) or a file of Downloads (download/NAME) and nothing a link in those folders leads
# to: they are the account's own programs' to write in, and rudolfd reads as root. Compiled from rudolfd.c (fixtures/iconapi.c); honest links
# (icon themes are full of them) still work. Then each check is taken out of a copy, and its case has to fail. Made-up files only. Needs
# root (a private mount namespace).   sh iconlink165_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$IL_INNER" ] && exec env IL_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/iconlink.XXXXXX); S=$T/src/iso; mkdir -p $S/sys $S/qt/host/fixtures
cp $HERE/../../sys/*.c $HERE/../../sys/*.inc $HERE/../../sys/*.h $S/sys/; cp $HERE/fixtures/iconapi.c $S/qt/host/fixtures/
build() { gcc -O1 -w -DDEBIAN_BIN='"/bin/true"' -o $1 $S/qt/host/fixtures/iconapi.c -lz 2>$T/cc || { tail -5 $T/cc; echo "FAIL build"; return 1; }; }
build $T/t || exit 1
mount --make-rprivate / 2>/dev/null; mount -t tmpfs none /run; mkdir -p /run/rudolf; mount -t tmpfs none /home
MKP=; [ -d /persist ] || { mkdir /persist && MKP=1; }; mount -t tmpfs none /persist
trap 'umount /persist; [ -z "$MKP" ] || rmdir /persist; rm -rf $T' EXIT
H=/home/acct1001; L=.local/share/icons/hicolor/48x48/apps; I=$H/$L; D=/persist/debian/usr/share; W=/home/rudolf/Downloads
mkdir -p $I $H/.ssh $H/.config/gh $H/Pictures $H/.dot/icons /home/acct1002 $D/icons/hicolor/48x48/apps $D/pixmaps /persist/debian/etc $W /home/rudolf/$L
printf 'A=1\nHOME=%s\nB=2\n' $H > /run/rudolf/acct-session.env
echo "SECRET key" > $H/.ssh/id; cp $H/.ssh/id $H/.ssh/k.png; echo "SECRET gh" > $H/.config/gh/t.png; echo "SECRET root" > /run/rudolf/root.png; echo "SECRET bob" > /home/acct1002/b.png; echo "SECRET deb" > /persist/debian/etc/shadow; echo "SECRET text" > $H/notes.txt; chmod 600 /run/rudolf/root.png
echo good > $I/good.png; echo mine > $H/Pictures/p.png; echo dot > $H/.dot/icons/d.svg; echo wine > /home/rudolf/$L/w.png; echo theme > $D/icons/hicolor/48x48/apps/t.png; echo pix > $D/pixmaps/x.svg; echo page > $D/pixmaps/x.html; echo page > /home/rudolf/$L/h.html
ln -s good.png $I/ln.png; ln -s $H/Pictures/p.png $I/pic.png; ln -s $H/.dot/icons/d.svg $I/dot.svg; ln -s ../icons/hicolor/48x48/apps/t.png $D/pixmaps/t.png; ln -s $D/pixmaps/x.svg $I/deb.svg
n=0; for x in $H/.ssh/id $H/.ssh/k.png $H/.config/gh/t.png /run/rudolf/root.png /home/acct1002/b.png /persist/debian/etc/shadow $H/notes.txt /etc/shadow; do n=$((n+1)); ln -s $x $I/bad$n.png; ln -s $x $D/pixmaps/bad$n.png; ln -s $x /home/rudolf/$L/bad$n.png; done
ln -s $H/.ssh $I/dir; mkfifo $I/pipe.png; mkdir $I/folder.png; ln -s /dev/zero $I/zero.png
mkdir -p /persist/debian/usr/lib/fox; echo lib > /persist/debian/usr/lib/fox/default48.png; echo "SECRET lib" > /persist/debian/usr/lib/fox/x.txt; ln -s ../../../../../lib/fox/default48.png $D/icons/hicolor/48x48/apps/lib.png; ln -s ../../lib/fox/x.txt $D/pixmaps/libtxt.png
echo file > $W/a.txt; echo '<b>page</b>' > $W/p.html; ln -s /run/rudolf/root.png $W/l.png; ln -s a.txt $W/la.txt; mkfifo $W/f.txt; chown -hR 1001:1001 $H
N=0; F=0; M=; BAD=; B=$T/t
ok() { if [ -n "$M" ]; then [ "$2" = 1 ] || BAD="$BAD $1"; return; fi; N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1. $4"; else echo "FAIL $1. $4 - $(echo "$3" | head -c 700)"; F=$((F+1)); fi; }
c200() { [ "$(echo "$1" | grep -c '^HTTP/1.1 200 ')" = "$2" ]; }
t() { timeout 4 $B "$@" 2>/dev/null; }
cases() {
	o=$(t "icon $I/good.png" "icon /home/rudolf/$L/w.png" "icon $D/icons/hicolor/48x48/apps/t.png" "icon $D/pixmaps/x.svg")
	ok 1 "$(c200 "$o" 4 && [ "$(echo "$o" | grep -c '|image/')" = 4 ] && echo 1)" "$o" "icons as they are: the account's own, Wine's, a theme's, an SVG"
	o=$(t "icon $I/ln.png" "icon $D/pixmaps/t.png" "icon $I/pic.png" "icon $I/dot.svg" "icon $I/deb.svg")
	ok 2 "$(c200 "$o" 5 && echo "$o" | grep -q '|theme' && echo "$o" | grep -q '|dot' && echo 1)" "$o" "honest links: to an icon beside it, inside a theme, to a picture of the person's own (in a hidden folder too), to Debian's"
	set --; for k in 1 2 3 4 5 6 7 8; do set -- "$@" "icon $I/bad$k.png" "icon $D/pixmaps/bad$k.png" "icon /home/rudolf/$L/bad$k.png"; done; o=$(t "$@" "icon $I/dir/k.png")
	ok 3 "$([ "$(echo "$o" | grep -c '^HTTP/1.1 404 ')" = 25 ] && ! echo "$o" | grep -q SECRET && echo 1)" "$(echo "$o" | grep -v ' 404 ')" "links to a key, a program's token, root's own file, another account's, Debian's and the system's passwords, a text: none given (25)"
	o=$(t "icon $I/pipe.png" "icon $I/folder.png" "icon $I/zero.png" "icon $D/pixmaps/x.html" "icon /home/rudolf/$L/h.html" "icon $I/none.png")
	ok 4 "$([ "$(echo "$o" | grep -c '^HTTP/1.1 404 ')" = 6 ] && echo 1)" "$o" "a pipe (not waited on), a folder, a device, what is no picture, nothing there"
	o=$(t "icon $I/../../../../../../.ssh/k.png" "icon /etc/x.png" "icon $H/Pictures/p.png")
	ok 5 "$([ "$(echo "$o" | grep -c '^HTTP/1.1 400 ')" = 3 ] && echo 1)" "$o" "any other path: refused, as before"
	o=$(t "icon $D/icons/hicolor/48x48/apps/lib.png" "icon $D/pixmaps/libtxt.png")
	ok 8 "$(c200 "$o" 1 && echo "$o" | sed -n 1p | grep -q '|lib' && ! echo "$o" | grep -q SECRET && echo 1)" "$o" "a theme's link to a package's picture in Debian's /usr/lib (Firefox's): shown; to a text there: not"
	mv /persist/debian /persist/vault-debian; ln -s /persist/vault-debian /persist/debian
	o=$(t "icon $D/icons/hicolor/48x48/apps/t.png" "icon $D/pixmaps/t.png" "icon $D/icons/hicolor/48x48/apps/lib.png" "icon $D/pixmaps/bad6.png" "icon $D/pixmaps/bad4.png"); rm /persist/debian; mv /persist/vault-debian /persist/debian
	ok 9 "$(c200 "$o" 3 && ! echo "$o" | grep -q SECRET && echo 1)" "$o" "Debian in the encrypted folder (/persist/debian a link into it): its icons are shown, what is no icon is not"
	mv /persist/debian/usr /persist/debian/usr0; mkdir -p /run/rudolf/fake/share/pixmaps; echo SECRET > /run/rudolf/fake/share/pixmaps/s.png; ln -s /run/rudolf/fake /persist/debian/usr
	o=$(t "icon $D/pixmaps/s.png"); rm /persist/debian/usr; mv /persist/debian/usr0 /persist/debian/usr
	ok 10 "$([ "$(echo "$o" | grep -c '^HTTP/1.1 404 ')" = 1 ] && ! echo "$o" | grep -q SECRET && echo 1)" "$o" "Debian's own /usr made a link to somewhere else: nothing there is given"
	o=$(t "download a.txt" "download p.html"); ok 6 "$(c200 "$o" 2 && echo "$o" | grep -q '|file' && ! echo "$o" | grep -q '|text/html' && echo 1)" "$o" "a file of Downloads; a web page there is given as text"
	o=$(t "download l.png" "download la.txt" "download f.txt"); ok 7 "$([ "$(echo "$o" | grep -c '^HTTP/1.1 404 ')" = 2 ] && echo "$o" | sed -n 3p | grep -q '|$' && ! echo "$o" | grep -q SECRET && echo 1)" "$o" "a link in Downloads: not given; a pipe is not waited on"
}
cases
mut() { cp $S/sys/rudolfd.c $T/keep; M=1; BAD=; python3 -I - $S/sys/rudolfd.c "$3" "$4" <<'P' || { M=; N=$((N+1)); F=$((F+1)); echo "FAIL without $2: not in the source as written here"; return; }
import sys
p,a,b=sys.argv[1:];s=open(p).read()
if s.count(a)!=1: sys.exit(1)
open(p,'w').write(s.replace(a,b))
P
	build $T/m && { B=$T/m; cases; }; cp $T/keep $S/sys/rudolfd.c; B=$T/t; M=; N=$((N+1)); case "$BAD " in *" $1 "*) echo "PASS without $2: case$BAD fails";; *) echo "FAIL without $2: case $1 should fail; failing:$BAD"; F=$((F+1));; esac; }
mut 3 "the look at where a link ends" 'serve_fd_as(r, deb_icon_open(pth), pth, 0);' 'serve_file(r, pth);'
mut 3 "the names locked in the home" ' && !fsu_home_locked(rel)); }' '); }'
mut 3 "a picture at the end of the link" '&& !strncmp(mime(t), "image/", 6) && !fsu_home_locked' '&& !fsu_home_locked'
mut 9 "Debian's real place" 'if (!realpath(PERSIST "/debian", d)) return 0;' 'strcpy(d, PERSIST "/debian");'
mut 10 "/usr as Debian's own folder" 'if (!realpath(PERSIST "/debian", d)) return 0;' 'if (!realpath(PERSIST "/debian/usr", d)) return 0; return !strncmp(t, d, strlen(d));'
mut 8 "a picture at the end of Debian's link" '(deb_real(t) && !strncmp(mime(t), "image/", 6))' 'deb_real(t)'
mut 4 "a regular file" 'int ok = n > 0 && !fstat(o, &st) && S_ISREG(st.st_mode);' 'int ok = n > 0;'
mut 4 "a picture by its name" 'if (strncmp(mime(pth), "image/", 6)) return -1;' ''
mut 7 "Downloads opened without a link" 'serve_fd_as(r, dl_open_file(fp, O_RDONLY | O_NONBLOCK), fp, 1);' 'serve_file(r, fp);'
echo "$((N-F))/$N passed"; [ $F = 0 ]
