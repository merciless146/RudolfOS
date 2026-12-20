#!/bin/sh
# 1.6.4 (the owner's ThinkPad, 2026-12-19): "rudolf-debian check ID" -- whether a launcher's program is there, read from
# outside (Debian's /home/rudolf is the account's folder, the rest Debian's own tree), never by starting Debian. Six launchers on
# the account's Desktop started a test Chromium in ~/.cache that was long gone; the desktop showed them as working programs.
#   sh debcheck164_t.sh      (root; builds rudolf-debian; a mount namespace of its own with /persist, /home and /run/rudolf
#                             as empty folders and a stand-in Debian of folders and files only)
set -u
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys
[ "$(id -u)" = 0 ] || { echo "run as root"; exit 2; }
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
gcc -O2 -w -o "$W/rudolf-debian" "$SYS/rudolf-debian.c" -lcrypto 2>"$W/cc.txt" || { cat "$W/cc.txt"; exit 1; }
# (read here: the test's own /home is covered below)
R13=$(grep -q 'if (!strcmp(what, "check"))' "$SYS/rudolfd.c" && grep -A12 'if (!strcmp(what, "check"))' "$SYS/rudolfd.c" | grep -q 'strcmp(out, "there") && strcmp(out, "missing") && strcmp(out, "unknown")' && echo 1)
R14=$(grep -q 'snprintf(uid, sizeof uid, "u-%s", id + 2);' "$SYS/rudolf-debian.c" && echo 1)
unshare -m --propagation private sh -s "$W" "$R13" "$R14" <<'EOF2'
W=$1; R13=$2; R14=$3; P=0; F=0
ok() { if [ "$2" = 1 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
mkdir -p /persist /home /run/rudolf 2>/dev/null
mount -t tmpfs t /persist && mount -t tmpfs t /home && mount -t tmpfs t /run/rudolf || { echo "cannot make the folders"; exit 1; }
D=/persist/debian; mkdir -p $D/etc $D/usr/bin $D/usr/games $D/bin /home/rudolf/Desktop /home/rudolf/.cache/tool
echo test > $D/etc/rudolf-debian; touch $D/.rudolf-ready
: > $D/usr/bin/foo; chmod 755 $D/usr/bin/foo; ln -s /etc/alternatives/bar $D/usr/bin/bar; : > $D/usr/games/game
: > /home/rudolf/.cache/tool/run; chmod 755 /home/rudolf/.cache/tool/run
L() { printf '[Desktop Entry]\nType=Application\nName=%s\nExec=%s\n' "$1" "$2" > "/home/rudolf/Desktop/$3"; }
hex() { printf %s "$1" | od -An -tx1 | tr -d ' \n'; }
R=$W/rudolf-debian; c() { $R check "d-$(hex "$1")" 2>&1; }
L 'Rudolf OS' '/home/rudolf/.cache/ms-playwright/chromium-1187/chrome-linux/chrome --user-data-dir=/tmp/x --app-id=y' gone.desktop
L Tool '/home/rudolf/.cache/tool/run %U' tool.desktop
L Foo 'foo --x' foo.desktop
L Bar 'bar' bar.desktop
L Game 'game' game.desktop
L Nope 'nope-program' nope.desktop
L Env 'env A=1 -u B /usr/bin/foo' env.desktop
L EnvGone 'env A=1 /usr/bin/gone' envgone.desktop
L Drive '/media/STICK/app' drive.desktop
L Tmp '/tmp/app' tmp.desktop
L Up '/usr/../usr/bin/foo' up.desktop
L Debs '/usr/bin/foo' abs.desktop
o=$(c gone.desktop); ok "1. a launcher whose program in ~/.cache is gone: missing (the owner's six)" "$([ "$o" = missing ] && echo 1)" "$o"
o=$(c tool.desktop); ok "2. a program in the account's folder (Debian's /home/rudolf) that is there: there" "$([ "$o" = there ] && echo 1)" "$o"
o=$(c abs.desktop); ok "3. an absolute program in Debian's own tree: there" "$([ "$o" = there ] && echo 1)" "$o"
o=$(c foo.desktop); o2=$(c game.desktop); ok "4. a bare name, found in Debian's program folders (/usr/bin, /usr/games): there" "$([ "$o" = there ] && [ "$o2" = there ] && echo 1)" "$o $o2"
o=$(c bar.desktop); ok "5. a program that is a link (to Debian's /etc/alternatives, not this tree's): there" "$([ "$o" = there ] && echo 1)" "$o"
o=$(c nope.desktop); ok "6. a bare name in none of them: missing" "$([ "$o" = missing ] && echo 1)" "$o"
o=$(c env.desktop); o2=$(c envgone.desktop); ok "7. env and its settings are looked past: the program after them decides" "$([ "$o" = there ] && [ "$o2" = missing ] && echo 1)" "$o $o2"
o=$(c drive.desktop); o2=$(c tmp.desktop); o3=$(c up.desktop); ok "8. a program on a drive, in /tmp, or a path with .. : unknown (never called missing)" "$([ "$o" = unknown ] && [ "$o2" = unknown ] && [ "$o3" = unknown ] && echo 1)" "$o $o2 $o3"
$R check "d-$(hex nothere.desktop)" >/dev/null 2>&1; r1=$?; $R check 'd-2e2e2f78' >/dev/null 2>&1; r2=$?; $R check 'x;y' >/dev/null 2>&1; r3=$?
ok "9. a launcher that is not there, a name with a slash, or a bad id: refused (not an answer)" "$([ $r1 != 0 ] && [ $r2 != 0 ] && [ $r3 != 0 ] && echo 1)" "$r1 $r2 $r3"
ok "10. nothing was started: no Debian keeper, nothing written in /run/rudolf" "$([ -z "$(ls -A /run/rudolf)" ] && ! pgrep -f 'rudolf-debian.*keeper' >/dev/null && echo 1)" "$(ls -A /run/rudolf)"
# the account's own folder (account mode): Debian's /home/rudolf is /home/acctUID
mkdir -p /home/acct1002/Desktop /home/acct1002/bin; : > /home/acct1002/bin/mine; chown -R 1002 /home/acct1002
printf 'USER=acct1002\nHOME=/home/acct1002\nXDG_RUNTIME_DIR=/run/user/1002\n' > /run/rudolf/acct-session.env
printf '[Desktop Entry]\nType=Application\nName=Mine\nExec=/home/rudolf/bin/mine\n' > /home/acct1002/Desktop/mine.desktop
printf '[Desktop Entry]\nType=Application\nName=Gone\nExec=/home/rudolf/.cache/tool/run\n' > /home/acct1002/Desktop/other.desktop
o=$(c mine.desktop); o2=$(c other.desktop)
ok "11. signed in to an account: its own Desktop's launchers, /home/rudolf read as the account's folder (not rudolf's)" "$([ "$o" = there ] && [ "$o2" = missing ] && echo 1)" "$o $o2"
rm /run/rudolf/acct-session.env; rm $D/.rudolf-ready
o=$(c foo.desktop); ok "12. Debian not set up: unknown" "$([ "$o" = unknown ] && echo 1)" "$o"
ok "13. rudolfd's debian/check takes only an app id's characters and answers one of the three words" "$R13"
ok "14. a Desktop launcher's \"d-\" id is read (1.6.4: it was refused as a bad app id, so none ever opened)" "$R14"
echo "$P/$((P+F)) passed"; [ $F = 0 ]
EOF2
