#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 9, item 6): Wine itself inside the walls rudolf-debian puts a Windows program in. Built here:
# rudolf-debian's own winecage() and cage_bus() (from rudolf-debian.c, as iso/qt/host/winecage164_t.sh builds them) and
# cageprobe.exe (a Windows program that opens files through Wine's own calls). In a mount namespace of the test's own with a
# stand-in account folder (/home/rudolf, user 1000), the real Wine:
#   1. sets up a new Wine folder (~/.wine) from inside the walls, and runs the program from the folder picked for it;
#   2. the program reads and writes its Wine folder (C:) and the folder picked for it, reads the one picked to read, and is
#      refused the Documents (also through the Wine folder's own link to them), ~/.ssh, another account's folder, and listing
#      the account's folder: Wine's server, which opens the files, is inside the same walls (it was started inside them);
#   3. a second program while the first one's server still runs (the same walls): runs;
#   4. Wine's server started outside the walls (as from the Terminal): the program is not started, and says why.
# 1.6.5 (docs/plan-1.6.5.md Part 29, item 6), a Desktop of Wine's own (wc_desktop):
#   5. in a new Wine folder set up inside the walls, a setup's shortcut on the desktop is made (0x80070005 before), in the
#      Wine folder's users/rudolf/Desktop; nothing of it is in the account's Desktop, which stays refused;
#   6. a Wine folder made outside the walls, whose Desktop is Wine's link to the account's: the same after the next start, and
#      what was saved through the link is still in the account's Desktop, untouched; the C: drive's other files too;
#   7. Wine brought up to date there (wineboot -u), with something in that Desktop and with nothing: still a folder.
# WINE: Wine's loader (default /usr/lib/wine/wine64; Debian's and Ubuntu's). Needs root (or sudo -n) for the namespaces;
# only processes started here are stopped.   sh winecage164_wine_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); S=$HERE/../../sys
WINE=${WINE:-/usr/lib/wine/wine64}; WS=$(dirname "$WINE")/wineserver; [ -x "$WS" ] || WS=$(command -v wineserver)
W=$(mktemp -d /var/tmp/winecage.XXXXXX); chmod 755 $W; P=0; F=0
ok() { if [ "$2" = 1 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1"; printf "%s\n" "$3" | sed 's/^/    /' | tail -40; fi; }
trap 'rm -rf "$W"' EXIT
SU=""; [ "$(id -u)" = 0 ] || SU="sudo -n"
$SU true 2>/dev/null || { echo "SKIP: needs root or sudo for the namespaces"; exit 0; }
[ -x "$WINE" ] || { echo "FAIL no Wine at $WINE"; exit 1; }
cat > $W/h.c <<X
#define RUDOLF_DEBIAN_NO_MAIN
#include "$S/rudolf-debian.c"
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
x86_64-w64-mingw32-gcc -O1 -o $W/cageprobe.exe $HERE/fixtures/cageprobe.c -lole32 -luuid -lshell32 || { echo "FAIL cageprobe.exe did not build"; exit 1; }
$WINE --version
# the stand-in account; Wine asks who user 1000 is: a copy of passwd with "rudolf", bound over the namespace's own
grep -v '^[^:]*:[^:]*:1000:' /etc/passwd > $W/passwd; echo 'rudolf:x:1000:1000:Rudolf:/home/rudolf:/bin/sh' >> $W/passwd
SETUP="mount --make-rprivate / && mount --bind $W/passwd /etc/passwd && mount -t tmpfs t /home && mkdir -p /run/user && mount -t tmpfs t /run/user && mkdir -p /run/user/1000 && chown 1000:1000 /run/user/1000
  H=/home/rudolf; mkdir -p \$H/.ssh \$H/Documents \$H/Games/Star \$H/Games/Ro \$H/.config/rudolf /home/bob
  echo key > \$H/.ssh/id_ed25519; echo letter > \$H/Documents/letter.txt; echo save > \$H/Games/Star/save.dat; echo ro > \$H/Games/Ro/data.pak
  echo bob > /home/bob/notes; cp $W/cageprobe.exe \$H/Games/Star/game.exe
  printf 'w\t/home/rudolf/.wine\tu-star\t/home/rudolf/Games/Star\nr\t/home/rudolf/.wine\tu-star\t/home/rudolf/Games/Ro\n' > \$H/.config/rudolf/wine-folders
  chown -R 1000:1000 \$H"
RUN="env HOME=/home/rudolf USER=rudolf WINEPREFIX=/home/rudolf/.wine WINEDEBUG=-all WINEDLLOVERRIDES=mscoree,mshtml= $WINE /home/rudolf/Games/Star/game.exe"
PROBE='r:Z:\home\rudolf\Games\Star\save.dat w:Z:\home\rudolf\Games\Star\new.sav r:Z:\home\rudolf\Games\Ro\data.pak w:Z:\home\rudolf\Games\Ro\new.pak w:C:\made.txt r:C:\made.txt
  r:Z:\home\rudolf\Documents\letter.txt w:Z:\home\rudolf\Documents\x.txt r:Z:\home\rudolf\.ssh\id_ed25519 r:Z:\home\bob\notes d:Z:\home\rudolf d:Z:\home\rudolf\Games\Star'
PROBE=$(printf '%s' "$PROBE" | tr '\n' ' ' | sed 's/\\/\\\\/g')   # (one line, each \ doubled: the namespace's shell takes one away)
KILL="WINEPREFIX=/home/rudolf/.wine HOME=/home/rudolf setpriv --reuid=1000 --regid=1000 --clear-groups $WS -k 2>/dev/null; WINEPREFIX=/home/rudolf/.wine HOME=/home/rudolf setpriv --reuid=1000 --regid=1000 --clear-groups $WS -w 2>/dev/null"
o=$(timeout 600 $SU unshare -m sh -c "$SETUP
  echo '# first'; timeout 300 $W/h u-star - $RUN $PROBE </dev/null 2>&1; echo rc=\$?
  ls -d /home/rudolf/.wine/drive_c/windows /home/rudolf/.wine/dosdevices >/dev/null 2>&1 && echo prefix=made   # (system.reg comes when the server ends)
  echo '# second'; timeout 120 $W/h u-star - $RUN r:Z:\\\\home\\\\rudolf\\\\Games\\\\Star\\\\save.dat r:Z:\\\\home\\\\rudolf\\\\Documents\\\\letter.txt </dev/null 2>&1; echo rc=\$?
  $KILL
  echo '# outside'; WINEPREFIX=/home/rudolf/.wine HOME=/home/rudolf setpriv --reuid=1000 --regid=1000 --clear-groups $WS -p </dev/null >/dev/null 2>&1
  timeout 2 tail -f /dev/null
  timeout 120 $W/h u-star - $RUN r:Z:\\\\home\\\\rudolf\\\\Documents\\\\letter.txt </dev/null 2>&1; echo rc=\$?
  $KILL" 2>&1 | tr -d '\r')   # (Wine's console ends its lines with CR LF)
first=$(printf "%s\n" "$o" | sed -n '/^# first/,/^# second/p'); second=$(printf "%s\n" "$o" | sed -n '/^# second/,/^# outside/p'); outside=$(printf "%s\n" "$o" | sed -n '/^# outside/,$p')
hasf() { printf '%s\n' "$first" | grep -qxF "$1"; }
ok "1. a new Wine folder set up inside the walls, the program run from its picked folder" "$(printf "%s\n" "$o" | grep -qx prefix=made && hasf 'yes r Z:\home\rudolf\Games\Star\save.dat' && echo 1)" "$o"
ok "2. its Wine folder (C:) written and read" "$(hasf 'yes w C:\made.txt' && hasf 'yes r C:\made.txt' && echo 1)" "$first"
ok "2. the folder picked for it: read and written; the one picked to read: read, not written" "$(hasf 'yes w Z:\home\rudolf\Games\Star\new.sav' && hasf 'yes r Z:\home\rudolf\Games\Ro\data.pak' && hasf 'no w Z:\home\rudolf\Games\Ro\new.pak' && hasf 'yes d Z:\home\rudolf\Games\Star' && echo 1)" "$first"
ok "2. refused through Wine's server: the Documents (read and write), ~/.ssh, another account's folder, the account's folder listed" "$(hasf 'no r Z:\home\rudolf\Documents\letter.txt' && hasf 'no w Z:\home\rudolf\Documents\x.txt' && hasf 'no r Z:\home\rudolf\.ssh\id_ed25519' && hasf 'no r Z:\home\bob\notes' && hasf 'no d Z:\home\rudolf' && echo 1)" "$first"
ok "2. the log says what it may use" "$(printf "%s\n" "$first" | grep -q '^rudolf: this Windows program may use its Wine folder (/home/rudolf/.wine) and 2 more folders' && echo 1)" "$first"
ok "3. a second program beside the first one's server (the same walls): runs, and is kept to them" "$(printf "%s\n" "$second" | grep -qxF 'yes r Z:\home\rudolf\Games\Star\save.dat' && printf "%s\n" "$second" | grep -qxF 'no r Z:\home\rudolf\Documents\letter.txt' && echo 1)" "$second"
ok "4. Wine's server started outside the walls: the program is not started, and says why" "$(printf "%s\n" "$outside" | grep -q '^rudolf: refused: Wine is already running for this Wine folder outside the walls' && printf "%s\n" "$outside" | grep -qx 'rc=5' && ! printf "%s\n" "$outside" | grep -q 'letter.txt' && echo 1)" "$outside"

# 1.6.5: the Desktop
WP=/home/rudolf/.wine; U=$WP/drive_c/users/rudolf; AS="env HOME=/home/rudolf USER=rudolf WINEPREFIX=$WP WINEDEBUG=-all WINEDLLOVERRIDES=mscoree,mshtml= setpriv --reuid=1000 --regid=1000 --clear-groups"
LOOK="if [ -L $U/Desktop ]; then echo desk=link; elif [ -d $U/Desktop ]; then echo desk=folder; else echo desk=none; fi; echo wine=[\$(echo \$(ls $U/Desktop/))]; echo mine=[\$(echo \$(ls /home/rudolf/Desktop))]"
DP='s:Star w:C:\\users\\rudolf\\Desktop\\saved.txt w:Z:\\home\\rudolf\\Desktop\\x.txt d:Z:\\home\\rudolf\\Desktop'
o=$(timeout 600 $SU unshare -m sh -c "$SETUP; mkdir \$H/Desktop; echo mine > \$H/Desktop/mine.txt; chown -R 1000:1000 \$H/Desktop
  timeout 300 $W/h u-star - $RUN $DP </dev/null 2>&1; $KILL; $LOOK" 2>&1 | tr -d '\r')
has() { printf '%s\n' "$o" | grep -qxF "$1"; }
ok "5. a new Wine folder: a setup's shortcut on the desktop is made, in Wine's own Desktop" "$(has 'yes s Star' && has desk=folder && has 'yes w C:\users\rudolf\Desktop\saved.txt' && printf '%s\n' "$o" | grep -qxF 'wine=[Star.lnk saved.txt]' && echo 1)" "$o"
ok "5. ...the account's Desktop is as it was, and refused (read and write)" "$(has 'mine=[mine.txt]' && has 'no w Z:\home\rudolf\Desktop\x.txt' && has 'no d Z:\home\rudolf\Desktop' && echo 1)" "$o"
o=$(timeout 600 $SU unshare -m sh -c "$SETUP; mkdir \$H/Desktop; echo mine > \$H/Desktop/mine.txt; chown -R 1000:1000 \$H/Desktop
  cd \$H; timeout 300 $AS $WINE \$H/Games/Star/game.exe w:C:\\\\users\\\\rudolf\\\\Desktop\\\\earlier.txt w:C:\\\\game.sav </dev/null 2>&1; $KILL
  echo '# before'; $LOOK; echo '# after'
  timeout 300 $W/h u-star - $RUN $DP r:C:\\\\game.sav </dev/null 2>&1; $KILL; $LOOK
  echo '# update'; timeout 300 $W/h u-star - env HOME=/home/rudolf USER=rudolf WINEPREFIX=$WP WINEDEBUG=-all WINEDLLOVERRIDES=mscoree,mshtml= $WINE wineboot -u </dev/null 2>&1; echo rc=\$?; $KILL; $LOOK
  echo '# empty'; rm $U/Desktop/*; timeout 300 $W/h u-star - env HOME=/home/rudolf USER=rudolf WINEPREFIX=$WP WINEDEBUG=-all WINEDLLOVERRIDES=mscoree,mshtml= $WINE wineboot -u </dev/null 2>&1; $KILL; $LOOK" 2>&1 | tr -d '\r')
all=$o; part() { o=$(printf '%s\n' "$all" | sed -n "/^# $1/,/^# $2/p"); }
part before after
ok "6. (a Wine folder made outside the walls: its Desktop is Wine's link to the account's, a file saved through it)" "$(has desk=link && has 'mine=[earlier.txt mine.txt]' && echo 1)" "$all"
part after update
ok "6. ...started inside the walls: a folder of Wine's own, said once; a setup's shortcut made; the C: drive's files as they were" "$(has 'yes s Star' && has desk=folder && has 'yes r C:\game.sav' && printf '%s\n' "$o" | grep -q '^rudolf: the Desktop of Windows programs is a folder' && echo 1)" "$all"
ok "6. ...what was saved on the account's Desktop before is there; nothing new is" "$(has 'mine=[earlier.txt mine.txt]' && has 'no w Z:\home\rudolf\Desktop\x.txt' && echo 1)" "$all"
part update empty
ok "7. Wine brought up to date: its Desktop is still the folder, with what was in it" "$(has desk=folder && has rc=0 && printf '%s\n' "$o" | grep -qxF 'wine=[Star.lnk saved.txt]' && ! printf '%s\n' "$o" | grep -q 'is a folder of Wine' && echo 1)" "$all"
part empty zzz
ok "7. ...and with nothing in it" "$(has desk=folder && has 'wine=[]' && echo 1)" "$all"
echo "$P/$((P+F)) passed"; [ $F = 0 ]
