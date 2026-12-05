#!/bin/sh
# 1.6.3 (the owner's ThinkPad, 2026-12-05: "Wine Windows Program Loader" started from the Start menu with no file: Wine's own
# "start: /unix option with arg missing argument for L\"/unix\"" (exit 1), and closing that left a blank white Wine window).
# rudolf-debian launch on a stand-in Debian of this computer's programs (as deblaunchgo163_t.sh):
#   1. Wine's loader (Debian's wine.desktop: Exec=wine start /unix %f, kept out of the menus, for the file types it opens)
#      with no file: refused, its message said, and Wine never started
#   2. ...with a .exe: started as before, Wine given the file
#   3. another launcher with a file's field code, and no file: still started (the refusal is Wine's loader's own)
#   4. rudolfd hands a refusal of rudolf-debian's to the page, which shows it (not Wine's error)
# Needs root (a mount namespace of its own) and gcc.   sh wineloader163_t.sh
set -u
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
command -v gcc >/dev/null || { echo "SKIP: needs gcc"; exit 0; }
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
gcc -O2 -w -o "$W/rudolf-debian" "$SYS/rudolf-debian.c" -lcrypto 2>"$W/cc.txt" || { cat "$W/cc.txt"; exit 1; }
# (read here: inside, /home is a tmpfs of its own, which hides a checkout under /home, as on GitHub's runner)
R4=$(grep -q 'spawn_debian_why(argv, why, sizeof why)' "$SYS/rudolfd.c" && grep -q 'reply_err(r->fd, 409, why\[0\] ? why' "$SYS/rudolfd.c" && echo 1)
R4W=$(grep -n 'spawn_debian_why\|reply_err(r->fd, 409, why' "$SYS/rudolfd.c")
unshare -m --propagation private sh -s "$W" "$SYS" "$R4" "$R4W" <<'EOS'
W=$1; SYS=$2; R4=$3; R4W=$4; P=0; F=0
ok() { if [ "$2" = 1 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
mkdir -p /persist /home /run/rudolf 2>/dev/null
mount -t tmpfs t /persist && mount -t tmpfs t /home && mount -t tmpfs t /run/rudolf || { echo "cannot make the folders"; exit 1; }
mkdir -p /persist/home/rudolf /home/rudolf && mount --bind /persist/home/rudolf /home/rudolf
D=/persist/debian; mkdir -p $D/bin $D/usr/bin $D/etc $D/proc $D/sys $D/dev $D/tmp $D/run $D/home/rudolf $D/root \
  $D/usr/share/applications $D/usr/share/wine/applications
for b in sh bash sleep setsid cat env; do p=$(command -v $b); cp -L "$p" $D/bin/$b; for l in $(ldd "$p" 2>/dev/null | grep -o '/[^ ]*'); do mkdir -p $D$(dirname $l); cp -L $l $D$l; done; done
echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' > $D/etc/passwd; echo test > $D/etc/rudolf-debian; touch $D/.rudolf-ready
# Wine's loader, as Debian's wine.desktop has it (NoDisplay: kept out of the menus, listed for the file types it opens)
cat > $D/usr/share/wine/applications/wine.desktop <<'DESK'
[Desktop Entry]
Type=Application
Name=Wine Windows Program Loader
Exec=wine start /unix %f
NoDisplay=true
MimeType=application/x-ms-dos-executable;application/x-msi;application/x-ms-shortcut;application/x-bat;
DESK
# a stand-in for Wine: it writes what it was given
cat > $D/usr/bin/wine <<'WINE'
#!/bin/sh
sleep 7611
WINE
# and another program that opens a file it is given (not Wine's)
cat > $D/usr/bin/player <<'PLAYER'
#!/bin/sh
sleep 7612
PLAYER
printf '[Desktop Entry]\nType=Application\nName=Player\nExec=/usr/bin/player %%f\n' > $D/usr/share/applications/player.desktop
chmod 755 $D/usr/bin/wine $D/usr/bin/player
chown -R 200000:200000 $D; chown 1000:1000 $D/home/rudolf; chmod 1777 $D/tmp
R="$W/rudolf-debian"; A=$($R pty k0 2>&1)   # (the sandbox started, as a Terminal tab does)
ran() { for p in /proc/[0-9]*; do c=$(tr '\0' ' ' < $p/cmdline 2>/dev/null); case "$c" in *"/usr/bin/$1 "*) [ "$(cut -d' ' -f3 $p/stat 2>/dev/null)" != Z ] && { echo "${c#*/usr/bin/$1 }"; return 0; };; esac; done; return 1; }
w8() { i=0; while [ $i -lt ${2:-50} ]; do eval "$1" && return 0; timeout 0.2 tail -f /dev/null; i=$((i+1)); done; return 1; }
w8 '[ -S /run/rudolf/term/k0.sock ]' 50
st=0; o=$($R launch wine 2>&1) || st=$?
ok "1. Wine's loader with no file: refused, with its message, and Wine never started" \
  "$([ $st != 0 ] && [ "$o" = "Choose a Windows program (.exe, .msi) to open with the Wine Program Loader" ] && ! ran wine >/dev/null && echo 1)" \
  "status $st: $o / wine running: $(ran wine)"
st=0; $R launch wine /home/rudolf/setup.exe >/dev/null 2>&1 || st=$?
w8 'ran wine >/dev/null' 50
ok "2. ...with a .exe: started as before, Wine given the file" \
  "$([ $st = 0 ] && [ "$(ran wine)" = "start /unix /home/rudolf/setup.exe " ] && echo 1)" \
  "status $st: $(ran wine)"
st=0; $R launch player >/dev/null 2>&1 || st=$?
w8 'ran player >/dev/null' 50
ok "3. another launcher with a file's field code, and no file: still started (the refusal is Wine's loader's own)" \
  "$([ $st = 0 ] && ran player >/dev/null && echo 1)" "status $st: $(ran player)"
ok "4. rudolfd hands the refusal to the page, which shows it (not Wine's error)" \
  "$R4" "$R4W"
pkill -f "sleep 761[12]" 2>/dev/null; $R stop >/dev/null 2>&1
echo "$P/$((P+F)) passed"; [ $F = 0 ]
EOS
