#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 9, item 6): a Windows program kept to its own Wine folder. rudolf-debian's own winecage() and
# cage_bus() (built alone from rudolf-debian.c, as blzrun161_t.sh builds run_only) in a mount namespace of the test's own with a
# stand-in account folder (/home/rudolf, the account's user 1000): the program reads and writes its Wine folder and a folder
# picked for it, reads one picked to read and the folder of the file it was opened with (which joins the list), and is refused
# the rest: the Documents, ~/.ssh, another account's folder, the list itself, a launcher beside the account's own, running a
# program from its Wine folder; the session's bus is covered. A folder of the list swapped for a link is not followed; a Wine
# folder that is not one is refused and nothing runs; Wine's server running outside the walls is told and nothing runs; "off"
# switches it off. Then rudolf-winecage.h's own functions (which launches are Windows programs, the Wine folder, what may be
# picked, the list, the walls' mark, Wine's server found in a stand-in /proc), and rudolf-debian's launch wiring.
# The stand-in "Windows program" is sh (the walls are the process's, whatever it runs; Wine itself under them is winecage164_wine_t.sh, run by the CI
# workflow's, winecage-check.yml). Needs root (or sudo -n) for the namespaces; nothing outside them is touched, and only
# processes this test started are stopped.   sh winecage164_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); S=$HERE/../../sys
W=$(mktemp -d /var/tmp/winecage164.XXXXXX); P=0; F=0
ok() { if [ "$2" = 1 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1 - $3"; fi; }
SU=""; [ "$(id -u)" = 0 ] || SU="sudo -n"
cleanup() { [ -n "$SRV" ] && $SU kill "$SRV" 2>/dev/null; rm -rf "$W"; }
trap cleanup EXIT
cat > $W/h.c <<X
#define RUDOLF_DEBIAN_NO_MAIN
#include "$S/rudolf-debian.c"
/* h ID FILE|- CMD ARGS...: as enter() does for a Windows program (cage_bus as root, then the account's user), then winecage */
int main(int c, char **v)
{
	if (c < 4) return 2;
	if (cage_bus()) { perror("cage_bus"); return 1; }
	if (setgroups(0, NULL) || setresgid(1000, 1000, 1000) || setresuid(1000, 1000, 1000)) return 3;
	if (chdir("/home/rudolf")) return 4;
	if (winecage(v[1], v + 3, strcmp(v[2], "-") ? v[2] : NULL)) return 5;
	execvp(v[3], v + 3); return 127;
}
X
gcc -O1 -w -o $W/h $W/h.c -lcrypto -ldl || { echo "FAIL the harness did not build"; exit 1; }
cat > $W/u.c <<X
#include "$S/rudolf-winecage.h"
/* the header's own functions, one command a call */
int main(int c, char **v)
{
	if (c > 1 && !strcmp(v[1], "windows")) { printf("%d\n", wc_windows(v[2], v + 3)); return 0; }
	if (c > 1 && !strcmp(v[1], "prefix")) { char p[WC_PATH]; wc_prefix(v + 3, v[2], p, sizeof p); printf("%s\n", p); return 0; }
	if (c > 1 && !strcmp(v[1], "prefixok")) { const char *w = wc_prefix_ok(v[2], v[3]); printf("%s\n", w ? w : "ok"); return 0; }
	if (c > 1 && !strcmp(v[1], "pick")) { const char *w = wc_pick_ok(v[2], v[3], v[4][0]); printf("%s\n", w ? w : "ok"); return 0; }
	if (c > 1 && !strcmp(v[1], "mark")) {   /* mark CONF HOME PREFIX */
		static struct wc_ent e[WC_MAX]; int off, n = wc_conf_read(v[2], e, WC_MAX, &off); struct wc_walls *w = malloc(sizeof *w);
		wc_walls(w, v[3], v[4], e, n, 1000); printf("%s %d %d\n", w->cage, n, off); return 0; }
	if (c > 1 && !strcmp(v[1], "roundtrip")) {   /* roundtrip IN OUT */
		static struct wc_ent e[WC_MAX]; int off, n = wc_conf_read(v[2], e, WC_MAX, &off);
		if (wc_conf_write(v[3], e, n, off)) return 1;
		printf("%d %d\n", n, off); return 0; }
	if (c > 1 && !strcmp(v[1], "server")) {   /* server PROC HOME PREFIX */
		char cage[40]; pid_t p = 0; int f = wc_server(v[2], getuid(), v[3], v[4], cage, sizeof cage, &p);
		printf("%d %d [%s]\n", f, (int)p, f ? cage : ""); return 0; }
	if (c > 1 && !strcmp(v[1], "desktop")) {   /* desktop CONF PREFIX USER (1.6.5) */
		static struct wc_ent e[WC_MAX]; int off, n = wc_conf_read(v[2], e, WC_MAX, &off);
		int r = wc_desktop(v[3], v[4], e, n); printf("%d%s\n", r, r < 0 ? strerror(errno) : ""); return 0; }
	return 2;
}
X
gcc -O1 -Wall -o $W/u $W/u.c || { echo "FAIL the header's harness did not build"; exit 1; }
$SU true 2>/dev/null || { echo "SKIP: needs root or sudo for the namespaces"; echo "0/0 passed"; exit 0; }
[ "$($W/u mark /nonexistent /h /h/.wine | cut -d' ' -f1 | wc -c)" = 17 ] || { echo "FAIL the walls' mark"; exit 1; }
K="-----BEGIN OPENSSH PRIVATE KEY-----"   # (a key's first line only: no key is made or kept here)
# the stand-in account folder, made in each namespace (SETUP), and what the program tries (TRY)
SETUP="mount --make-rprivate / && mount -t tmpfs t /home && mkdir -p /run/user && mount -t tmpfs t /run/user && mkdir -p /run/user/1000 && echo bus > /run/user/1000/bus
  H=/home/rudolf; mkdir -p \$H/.wine/drive_c/users \$H/.ssh \$H/Documents \$H/Games/Star \$H/Games/Ro \$H/Downloads \$H/Desktop \$H/.config/rudolf \$H/.local/share/applications /home/bob
  echo reg > \$H/.wine/system.reg; echo '$K' > \$H/.ssh/id_ed25519; echo letter > \$H/Documents/letter.txt; echo save > \$H/Games/Star/save.dat
  echo ro > \$H/Games/Ro/data.pak; echo MZ > \$H/Downloads/setup.exe; echo bob > /home/bob/notes; cp /bin/true \$H/.wine/drive_c/tool
  printf 'w\t/home/rudolf/.wine\tu-star\t/home/rudolf/Games/Star\nr\t/home/rudolf/.wine\tu-star\t/home/rudolf/Games/Ro\nw\t/home/rudolf/other\tu-x\t/home/rudolf/Documents\n' > \$H/.config/rudolf/wine-folders
  chown -R 1000:1000 \$H; chmod 755 /home/bob"
TRY='t() { if "$@" >/dev/null 2>&1; then echo "yes $*"; else echo "no $*"; fi; }
  t cat /home/rudolf/.wine/system.reg; t sh -c "echo x > /home/rudolf/.wine/drive_c/made.txt"
  t cat /home/rudolf/Games/Star/save.dat; t sh -c "echo x > /home/rudolf/Games/Star/new.sav"
  t cat /home/rudolf/Games/Ro/data.pak; t sh -c "echo x > /home/rudolf/Games/Ro/new.pak"
  t cat /home/rudolf/Downloads/setup.exe
  t cat /home/rudolf/.ssh/id_ed25519; t cat /home/rudolf/Documents/letter.txt; t cat /home/bob/notes; t ls /home/rudolf
  t sh -c "echo off >> /home/rudolf/.config/rudolf/wine-folders"; t sh -c "echo x > /home/rudolf/.local/share/applications/evil.desktop"
  t sh -c "echo x > /home/rudolf/.local/share/applications/wine/game.desktop"; t sh -c "echo x > /home/rudolf/.cache/wine/gecko.msi"
  t /home/rudolf/.wine/drive_c/tool; t /bin/true; t sh -c "echo x > /tmp/t.txt"; t cat /etc/hostname
  echo "bus=[$(cat /run/user/1000/bus 2>&1)] prefix=$WINEPREFIX cage=${RUDOLF_WINECAGE:+set}"'
o=$($SU unshare -m sh -c "$SETUP
  $W/h u-star /home/rudolf/Downloads/setup.exe env WINEPREFIX=/home/rudolf/.wine sh -c '$TRY'; echo rc=\$?
  echo list:; cat /home/rudolf/.config/rudolf/wine-folders" 2>&1)
has() { echo "$o" | grep -qx "$1"; }
ok "1. its Wine folder: read and written" "$(has 'yes cat /home/rudolf/.wine/system.reg' && has 'yes sh -c echo x > /home/rudolf/.wine/drive_c/made.txt' && echo 1)" "$o"
ok "2. a folder picked for it to write: read and written" "$(has 'yes cat /home/rudolf/Games/Star/save.dat' && has 'yes sh -c echo x > /home/rudolf/Games/Star/new.sav' && echo 1)" "$o"
ok "3. a folder picked to read: read, not written" "$(has 'yes cat /home/rudolf/Games/Ro/data.pak' && has 'no sh -c echo x > /home/rudolf/Games/Ro/new.pak' && echo 1)" "$o"
ok "4. the file it was opened with: its folder read, and kept in the list (to read, under its program)" "$(has 'yes cat /home/rudolf/Downloads/setup.exe' && echo "$o" | sed -n '/^list:/,$p' | grep -q "^r	/home/rudolf/.wine	u-star	/home/rudolf/Downloads$" && echo 1)" "$o"
for f in /home/rudolf/.ssh/id_ed25519 /home/rudolf/Documents/letter.txt /home/bob/notes; do
	ok "5. refused: $f" "$(has "no cat $f" && echo 1)" "$o"; done
ok "5. refused: the account's folder listed; a folder picked for another Wine folder (Documents, for u-x's)" "$(has 'no ls /home/rudolf' && has 'no cat /home/rudolf/Documents/letter.txt' && echo 1)" "$o"
ok "6. refused: writing the list itself, or a launcher beside the account's own" "$(has 'no sh -c echo off >> /home/rudolf/.config/rudolf/wine-folders' && has 'no sh -c echo x > /home/rudolf/.local/share/applications/evil.desktop' && echo 1)" "$o"
ok "7. Wine's own places: its launchers' folder, its cache, /tmp, the system read" "$(has 'yes sh -c echo x > /home/rudolf/.local/share/applications/wine/game.desktop' && has 'yes sh -c echo x > /home/rudolf/.cache/wine/gecko.msi' && has 'yes sh -c echo x > /tmp/t.txt' && has 'yes cat /etc/hostname' && echo 1)" "$o"
ok "8. nothing is run from the Wine folder; the system's programs are" "$(has 'no /home/rudolf/.wine/drive_c/tool' && has 'yes /bin/true' && echo 1)" "$o"
ok "9. the session's bus covered; WINEPREFIX and the walls' mark set" "$(echo "$o" | grep -q '^bus=\[\] prefix=/home/rudolf/.wine cage=set$' && echo 1)" "$o"
ok "10. the program's log says what it may use, and where to give more" "$(echo "$o" | grep -q '^rudolf: this Windows program may use its Wine folder (/home/rudolf/.wine) and 3 more folders; the rest of your files are refused: Settings > Apps > Linux gives it another$' && echo 1)" "$o"

# a folder of the list swapped for a link: not followed
o=$($SU unshare -m sh -c "$SETUP
  rm -r /home/rudolf/Games/Ro && ln -s /home/rudolf/.ssh /home/rudolf/Games/Ro
  $W/h u-star - env WINEPREFIX=/home/rudolf/.wine sh -c 'cat /home/rudolf/Games/Ro/id_ed25519 >/dev/null 2>&1 && echo SEEN || echo gone'" 2>&1)
ok "11. a picked folder swapped for a link to ~/.ssh: not followed, and said" "$(echo "$o" | grep -qx gone && echo "$o" | grep -q '^rudolf: not given (a link, or moved since it was picked): /home/rudolf/Games/Ro$' && echo 1)" "$o"

# Wine folders that are not one: refused, nothing run
for pf in /home/rudolf /home/rudolf/Documents /home/rudolf/.config/rudolf /tmp/x /home/rudolf/.wine/../.ssh; do
	o=$($SU unshare -m sh -c "$SETUP; mkdir -p /tmp/x; echo r > /tmp/x/system.reg; echo r > /home/rudolf/.config/rudolf/system.reg
	  $W/h u-x - env WINEPREFIX=$pf sh -c 'echo RAN'; echo rc=\$?" 2>&1)
	ok "12. refused, nothing run: a Wine folder at $pf" "$(echo "$o" | grep -q '^rudolf: refused: its Wine folder' && echo "$o" | grep -qx 'rc=5' && ! echo "$o" | grep -q RAN && echo 1)" "$o"
done
o=$($SU unshare -m sh -c "$SETUP; rm -r /home/rudolf/.wine; $W/h u-x - wine64 2>&1; ls -d /home/rudolf/.wine" 2>&1)
ok "12. ~/.wine not made yet: allowed, and made (Wine fills it)" "$(echo "$o" | grep -qx /home/rudolf/.wine && ! echo "$o" | grep -q 'rudolf: refused' && echo 1)" "$o"

# Wine's server already running for the folder: with other walls (or none) the program is not started
cp /usr/bin/tail $W/wineserver
o=$($SU unshare -m sh -c "$SETUP
  WINEPREFIX=/home/rudolf/.wine setpriv --reuid=1000 --regid=1000 --clear-groups $W/wineserver -f /dev/null </dev/null >/dev/null 2>&1 & S=\$!
  timeout 1 tail -f /dev/null
  $W/h u-star - env WINEPREFIX=/home/rudolf/.wine sh -c 'echo RAN'; echo rc=\$?
  kill \$S; wait \$S 2>/dev/null
  WINEPREFIX=/home/rudolf/other setpriv --reuid=1000 --regid=1000 --clear-groups $W/wineserver -f /dev/null </dev/null >/dev/null 2>&1 & S=\$!
  timeout 1 tail -f /dev/null
  $W/h u-star - env WINEPREFIX=/home/rudolf/.wine sh -c 'echo RAN2'; echo rc=\$?
  kill \$S; wait \$S 2>/dev/null" 2>&1)
ok "13. Wine's server of the folder running outside the walls: told, nothing run" "$(echo "$o" | grep -q '^rudolf: refused: Wine is already running for this Wine folder outside the walls' && ! echo "$o" | grep -qx RAN && echo 1)" "$o"
ok "13. ...a server of another Wine folder is no bar" "$(echo "$o" | grep -qx RAN2 && echo 1)" "$o"

# switched off
o=$($SU unshare -m sh -c "$SETUP; echo off >> /home/rudolf/.config/rudolf/wine-folders
  $W/h u-star - env WINEPREFIX=/home/rudolf/.wine sh -c 'cat /home/rudolf/Documents/letter.txt'" 2>&1)
ok "14. \"off\" in the list: not kept, and said" "$(echo "$o" | grep -qx letter && echo "$o" | grep -q '^rudolf: this Windows program is not kept to its Wine folder (switched off' && echo 1)" "$o"

# the header's own functions
r=$($W/u windows /home/rudolf/.local/share/applications/wine/Programs/Star.desktop /bin/sh -c x)$($W/u windows /persist/debian/usr/share/wine/applications/wine.desktop wine start /unix x.exe)$($W/u windows /x/a.desktop env WINEPREFIX=/p wine64 C:\\x.exe)$($W/u windows /x/a.desktop winecfg)
r2=$($W/u windows /x/a.desktop winetricks)$($W/u windows /x/steam.desktop /usr/games/steam)$($W/u windows /home/rudolf/.local/share/applications/wine-extension-txt.desktop sh)$($W/u windows /x/a.desktop env -u X wine-stable y.exe)
ok "15. Windows programs: Wine's launchers whatever they run, Debian's Wine apps, a command that runs Wine (after env)" "$([ "$r" = 1111 ] && echo 1)" "$r"
ok "15. ...not winetricks, Steam, or a launcher beside Wine's folder; env -u NAME wine-stable is" "$([ "$r2" = 0001 ] && echo 1)" "$r2"
r=$($W/u prefix /home/rudolf env WINEPREFIX=/home/rudolf/Games/pfx/ wine x.exe)/$($W/u prefix /home/rudolf wine x.exe)/$($W/u prefix /home/rudolf env A=1 wine WINEPREFIX=/no)
ok "16. the Wine folder: env WINEPREFIX= (a trailing / dropped), else ~/.wine; never a word after the program" "$([ "$r" = /home/rudolf/Games/pfx//home/rudolf/.wine//home/rudolf/.wine ] && echo 1)" "$r"
h=/home/rudolf; bad=""
for c in "$h/Games/A w" "$h/Desktop r" "$h/Documents/sub w" "/media/usb/Games w" "$h/Desktop/x r"; do
	set -- $c; [ "$($W/u pick $h $1 $2)" = ok ] || bad="$bad [$c: $($W/u pick $h $1 $2)]"; done
for c in "$h w" "$h/.ssh r" "$h/Games/.x/y r" "$h/Desktop w" "/media r" "/etc r" "$h/../bob r" "$h/a//b r" "$h/Games/A x" "/home/rudolfx/a r" "relative r"; do
	set -- $c; [ "$($W/u pick $h $1 $2)" != ok ] || bad="$bad [$c allowed]"; done
ok "17. what may be picked: the account's folders and drives, not the folder itself, hidden ones, the Desktop to write, .. or //" "$([ -z "$bad" ] && echo 1)" "$bad"
printf '# note\nw\t/h/.wine\tu-a\t/h/G\nx\t/h/.wine\tu-a\t/h/bad\nr\t/h/.wine\tu-a\t/h/../e\nr\t/h/.wine\t\t/h/noid\noff\nr\t/h/.wine\tu-b\t/h/D\n' > $W/l1
r=$($W/u roundtrip $W/l1 $W/l2) && r="$r|$($W/u roundtrip $W/l2 $W/l3)"; d=$(diff $W/l2 $W/l3 && echo same)
ok "18. the list: bad lines dropped (a mode not r/w, a .. path, no program), \"off\" kept, written and read back the same" "$([ "$r" = "2 1|2 1" ] && [ "$d" = same ] && echo 1)" "$r $d $(cat $W/l2)"
printf 'w\t/h/.wine\tu-a\t/h/G\n' > $W/m1; printf 'w\t/h/.wine\tu-a\t/h/G\nr\t/h/.wine\tu-b\t/h/D\n' > $W/m2; printf 'w\t/h/.wine\tu-a\t/h/G\nr\t/h/other\tu-b\t/h/D\n' > $W/m3
m1=$($W/u mark $W/m1 /h /h/.wine | cut -d' ' -f1); m2=$($W/u mark $W/m2 /h /h/.wine | cut -d' ' -f1); m3=$($W/u mark $W/m3 /h /h/.wine | cut -d' ' -f1); m4=$($W/u mark $W/m1 /h /h/.wine | cut -d' ' -f1)
ok "19. the walls' mark: the same list the same mark; a folder added for the Wine folder changes it; another folder's does not" "$([ "$m1" = "$m4" ] && [ "$m1" != "$m2" ] && [ "$m1" = "$m3" ] && echo 1)" "$m1 $m2 $m3 $m4"
mkdir -p $W/proc/11 $W/proc/12 $W/proc/13 $W/proc/self
echo wineserver > $W/proc/11/comm; printf 'HOME=/h\0WINEPREFIX=/h/other\0' > $W/proc/11/environ
echo wineserver > $W/proc/12/comm; printf 'HOME=/h\0RUDOLF_WINECAGE=abc\0' > $W/proc/12/environ
echo bash > $W/proc/13/comm; printf 'WINEPREFIX=/h/.wine\0' > $W/proc/13/environ
r=$($W/u server $W/proc /h /h/.wine)/$($W/u server $W/proc /h /h/other)/$($W/u server $W/proc /h /h/third)
ok "20. Wine's server found by its folder (WINEPREFIX, or ~/.wine when none) with its mark; other programs ignored" "$([ "$r" = "1 12 [abc]/1 11 []/0 0 []" ] && echo 1)" "$r"

# 1.6.5 (docs/plan-1.6.5.md Part 29, item 6): Wine's link to the account's Desktop becomes a folder of its own
DT='echo x > /home/rudolf/.wine/drive_c/users/rudolf/Desktop/s.lnk && echo MADE; echo x > /home/rudolf/Desktop/y && echo OUT; ls /home/rudolf/Desktop >/dev/null 2>&1 && echo SEEN'
DL='[ -L $D ] && echo link || { [ -d $D ] && echo folder; }; echo "[$(echo $(ls /home/rudolf/Desktop))]"'
o=$($SU unshare -m sh -c "$SETUP; D=\$H/.wine/drive_c/users/rudolf/Desktop; mkdir \$H/.wine/drive_c/users/rudolf; ln -s /home/rudolf/Desktop \$D; echo m > \$H/Desktop/mine.txt
  ln -s /home/rudolf/Documents \$H/.wine/drive_c/users/rudolf/Documents; chown -hR 1000:1000 \$H
  $W/h u-star - env WINEPREFIX=/home/rudolf/.wine sh -c '$DT'; $DL; readlink \$H/.wine/drive_c/users/rudolf/Documents; stat -c %u:%a \$D
  $W/h u-star - env WINEPREFIX=/home/rudolf/.wine sh -c 'echo again'; ls \$D" 2>&1)
ok "23. Wine's link to the account's Desktop: a folder of its own, written; the account's Desktop as it was, and refused" "$(has MADE && has folder && has '\[mine.txt\]' && ! has OUT && ! has SEEN && has /home/rudolf/Documents && has 1000:755 && echo 1)" "$o"
ok "23. ...said once; the next start leaves it, and what is in it" "$([ "$(echo "$o" | grep -c '^rudolf: the Desktop of Windows programs is a folder')" = 1 ] && has again && has s.lnk && echo 1)" "$o"
o=$($SU unshare -m sh -c "$SETUP; rm -r \$H/.wine; D=\$H/.wine/drive_c/users/rudolf/Desktop
  $W/h u-star - env WINEPREFIX=/home/rudolf/.wine sh -c '$DT'; $DL" 2>&1)
ok "24. a Wine folder not made yet: has its own Desktop before Wine first runs (Wine links only a missing one); nothing said" "$(has MADE && has folder && ! has OUT && ! echo "$o" | grep -q 'rudolf: the Desktop' && echo 1)" "$o"
# what a program inside the walls could have left there, to be led outside them
o=$($SU unshare -m sh -c "$SETUP; C=\$H/.wine/drive_c; mkdir -p \$H/victim; ln -s /home/rudolf/Desktop \$H/victim/Desktop; ln -s /home/rudolf/victim \$C/users/eve; rm -rf \$C/users/rudolf; ln -s /home/rudolf/victim \$C/users/rudolf; chown -hR 1000:1000 \$H
  $W/h u-star - env WINEPREFIX=/home/rudolf/.wine sh -c 'echo RAN'; readlink \$H/victim/Desktop
  rm \$C/users/eve \$C/users/rudolf; rmdir \$C/users; ln -s /home/rudolf/victim \$C/users; mkdir \$H/victim/rudolf; ln -s /home/rudolf/Desktop \$H/victim/rudolf/Desktop; chown -hR 1000:1000 \$H
  $W/h u-star - env WINEPREFIX=/home/rudolf/.wine sh -c 'echo RAN2'; readlink \$H/victim/rudolf/Desktop
  rm -r \$C; ln -s /home/rudolf/victim \$C; rm -r \$H/victim/rudolf; mkdir -p \$H/victim/users/rudolf; ln -s /home/rudolf/Desktop \$H/victim/users/rudolf/Desktop; chown -hR 1000:1000 \$H
  $W/h u-star - env WINEPREFIX=/home/rudolf/.wine sh -c 'echo RAN3'; readlink \$H/victim/users/rudolf/Desktop" 2>&1)
ok "25. links left for it (a user, users, the C: drive, to a folder outside the walls): nothing there is changed, and the program starts" "$(has RAN && has RAN2 && has RAN3 && [ "$(echo "$o" | grep -cx /home/rudolf/Desktop)" = 3 ] && echo 1)" "$o"
# the header's own: which links stay
M=$W/desk; mkdir -p $M/acct/Desktop $M/pick/d $M/ro $M/pfx/drive_c/inside; M=$(cd $M && pwd -P); X=$M/pfx/drive_c/users
printf 'w\t%s\tu-a\t%s\nr\t%s\tu-a\t%s\nw\t%s\tu-b\t%s\nw\t%s\tu-a\t/media/gone\n' $M/pfx $M/pick $M/pfx $M/ro $M/otherpfx $M/acct $M/pfx > $M/l
mkdir -p $X/picked $X/inside $X/gone $X/ro $X/other $X/dead $X/rel $X/real/Desktop $X/file $X/Public $X/none
ln -s $M/pick/d $X/picked/Desktop; ln -s ../../inside $X/inside/Desktop; ln -s /media/gone/desk $X/gone/Desktop; ln -s $M/ro $X/ro/Desktop
ln -s $M/acct/Desktop $X/other/Desktop; ln -s /nowhere/desk $X/dead/Desktop; ln -s ../../../../acct/Desktop $X/rel/Desktop; echo f > $X/file/Desktop; ln -s $M/acct/Desktop $X/Public/Desktop
r=$($W/u desktop $M/l $M/pfx ann); k=""; for u in picked inside gone ro other dead rel real file Public none ann; do
	if [ -L $X/$u/Desktop ]; then k="$k $u:link"; elif [ -d $X/$u/Desktop ]; then k="$k $u:folder"; elif [ -e $X/$u/Desktop ]; then k="$k $u:file"; else k="$k $u:none"; fi; done
ok "26. a link into the Wine folder or a folder picked to write stays (its drive unplugged too); one to read only, to another's pick, to nowhere or a relative one to the Desktop goes" "$([ "$r" = 4 ] && [ "$k" = " picked:link inside:link gone:link ro:folder other:folder dead:folder rel:folder real:folder file:file Public:link none:none ann:folder" ] && [ -d $M/acct/Desktop ] && echo 1)" "$r$k"
r=$($W/u desktop $M/l $M/pfx ann); ok "26. ...and a second time there is nothing to do" "$([ "$r" = 0 ] && echo 1)" "$r"

# rudolf-debian's launch: a Windows program gets its walls; a refusal is the first line of the box
grep -q 'cage_ns = wc_windows(p, argv);' $S/rudolf-debian.c && grep -q 'if (cage_ns && winecage(id, argv, file)) _exit(3);' $S/rudolf-debian.c \
  && grep -q 'if (cage_ns && cage_bus())' $S/rudolf-debian.c && grep -q 'if (!strncmp(p, "rudolf: refused: ", 17)) return 4;' $S/rudolf-debian.c
ok "21. rudolf-debian's launch puts every Windows program in its walls, and a refusal heads the box of a program that ended" "$([ $? = 0 ] && echo 1)"
grep -q '"debian/winefolders"\|!strcmp(what, "winefolders")' $S/rudolfd.c && grep -q '!strcmp(what, "winefolder")' $S/rudolfd.c
ok "22. rudolfd's debian/winefolders and debian/winefolder (Settings' list) reach rudolf-debian" "$([ $? = 0 ] && echo 1)"
echo "$P/$((P+F)) passed"; [ $F = 0 ]
