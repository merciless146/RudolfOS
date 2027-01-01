#!/bin/sh
# 1.6.5: Uninstall of a Debian app by its launcher (rudolf-debian uninfo and undeb: its own commands, UNDEB), with the real dpkg and apt on three packages
# made here; and what rudolf-debian's list says of a launcher (sys; wine and its folder). Root, on a Debian or Ubuntu.   sh undeb165_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); [ "$(id -u)" = 0 ] && command -v dpkg-deb >/dev/null && command -v apt-get >/dev/null || { echo "SKIP: needs root, dpkg and apt"; exit 0; }
T=$(mktemp -d); N=0; F=0; A=/usr/share/applications; trap 'dpkg -P rudolf-untest-more rudolf-untest rudolf-untest-ess >/dev/null 2>&1; rm -rf $T' EXIT
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
mk() { d=$T/$1; mkdir -p $d/DEBIAN $d$A; printf 'Package: %s\nVersion: 1\nArchitecture: all\nMaintainer: Test <t@example.com>\nDescription: a test\n%s' $1 "$2" > $d/DEBIAN/control; echo "[Desktop Entry]" > $d$A/$1.desktop; dpkg-deb -b $d $T/$1.deb >/dev/null; dpkg -i $T/$1.deb >/dev/null 2>&1; }
cat > $T/h.c <<X
#define RUDOLF_DEBIAN_NO_MAIN
#include "$HERE/../../sys/rudolf-debian.c"
int main(int c, char **v)
{
	if (c == 1) { fputs(UNDEB, stdout); return 0; }
	desk k; if (read_desk(v[1], &k)) return 1; app_out("x", &k, 1, atoi(v[2])); return 0;
}
X
gcc -O1 -w -o $T/h $T/h.c -lcrypto -ldl || { echo "FAIL build"; exit 1; }
$T/h > $T/un.sh; un() { sh -c "$(cat $T/un.sh)" sh "$@" 2>&1; }; there() { dpkg-query -W -f='${db:Status-Status}' $1 2>/dev/null; }
mk rudolf-untest ""; mk rudolf-untest-more "Depends: rudolf-untest
"; mk rudolf-untest-ess "Protected: yes
"
o=$(un uninfo $A/rudolf-untest.desktop); ok "1. its package, and the one that needs it" "$([ "$o" = "package rudolf-untest
also rudolf-untest-more" ] && echo 1)" "$o"
o=$(un uninfo $A/rudolf-untest-more.desktop); ok "2. one nothing needs: alone" "$([ "$o" = "package rudolf-untest-more" ] && echo 1)" "$o"
o=$(un undeb $A/rudolf-untest.desktop 0); r=$?; ok "3. told of none while one goes with it: nothing is removed, and it says why" "$([ $r != 0 ] && [ "$(there rudolf-untest)$(there rudolf-untest-more)" = installedinstalled ] && echo "$o" | grep -q 'has changed' && echo 1)" "$r $o"
o=$(un undeb $A/rudolf-untest-ess.desktop 0); r=$?; ok "4. one Debian cannot be without: refused" "$([ $r != 0 ] && [ "$(there rudolf-untest-ess)" = installed ] && echo 1)" "$r $o"
echo x > $A/rudolf-untest-own.desktop; o=$(un undeb $A/rudolf-untest-own.desktop 0); r=$?; rm -f $A/rudolf-untest-own.desktop; ok "5. a launcher of no package: refused, and said" "$([ $r != 0 ] && echo "$o" | grep -q 'belongs to no package' && echo 1)" "$r $o"
o=$(un undeb $A/rudolf-untest.desktop 1); r=$?; ok "6. told of the one: both are gone" "$([ $r = 0 ] && [ "$(there rudolf-untest)" != installed ] && [ "$(there rudolf-untest-more)" != installed ] && [ ! -e $A/rudolf-untest.desktop ] && echo 1)" "$r $o"
printf '[Desktop Entry]\nType=Application\nName=Starport\nExec=env WINEPREFIX="/home/rudolf/.wine" wine-stable C:\\\\x.lnk\nPath=/home/rudolf/.wine/dosdevices/c:/users/rudolf/Starport\n' > $T/s.desktop
o=$($T/h $T/s.desktop 0); ok "7. the list says that Wine made it, and its folder in Wine's C:" "$(echo "$o" | grep -q '"wine":true,"wdir":"users/rudolf/Starport"}$' && echo "$o" | python3 -m json.tool >/dev/null && echo 1)" "$o"
sed -i 's#c:/users/rudolf/Starport#c:/users/../../..#' $T/s.desktop; o=$($T/h $T/s.desktop 0); ok "8. ...never one that leads out of it" "$(echo "$o" | grep -q '"wdir":""}$' && echo 1)" "$o"
o=$($T/h $T/rudolf-untest$A/rudolf-untest.desktop 1); printf '[Desktop Entry]\nType=Application\nName=A\nExec=a\n' > $T/a.desktop; o=$($T/h $T/a.desktop 1); ok "9. one of a package's says so" "$(echo "$o" | grep -q '"sys":true}$' && echo 1)" "$o"
echo "$((N-F))/$N passed"; [ $F = 0 ]
