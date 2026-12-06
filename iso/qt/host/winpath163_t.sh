#!/bin/sh
# 1.6.3 (the owner's ThinkPad, 2026-12-05: Starport GE's own launcher, read there -- Exec=env WINEPREFIX="/home/rudolf/.wine"
# wine-stable C:\\\\ProgramData\\\\Microsoft\\\\...\\\\Start\\ Menu\\\\...\\\\Starport\\ GE.lnk,
# Path=/home/rudolf/.wine/dosdevices/c:/users/rudolf/StarportGE). That folder is in the account's own Wine prefix, which rudolfd
# binds at /home/rudolf inside Debian: it exists there and nowhere on the host, so a check made outside Debian would call it
# missing. rudolf-debian launch on a stand-in Debian of this computer's programs (as wineloader163_t.sh):
#   1. that launcher: started in its folder inside Debian, Wine's c: link followed, the .lnk given to Wine as one word
#   2. a Path= that is not there: started in the account's home, never in Debian's /
#   3. a Path= with .. in it: the account's home, as before
#   4. no Path=: the account's home, as before
# Needs root (a mount namespace of its own) and gcc.   sh winpath163_t.sh
set -u
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
command -v gcc >/dev/null || { echo "SKIP: needs gcc"; exit 0; }
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
gcc -O2 -w -o "$W/rudolf-debian" "$SYS/rudolf-debian.c" -lcrypto 2>"$W/cc.txt" || { cat "$W/cc.txt"; exit 1; }
unshare -m --propagation private sh -s "$W" "$SYS" <<'EOS'
W=$1; SYS=$2; P=0; F=0
ok() { if [ "$2" = 1 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
mkdir -p /persist /home /run/rudolf 2>/dev/null
mount -t tmpfs t /persist && mount -t tmpfs t /home && mount -t tmpfs t /run/rudolf || { echo "cannot make the folders"; exit 1; }
mkdir -p /persist/home/rudolf /home/rudolf && mount --bind /persist/home/rudolf /home/rudolf
D=/persist/debian; mkdir -p $D/bin $D/usr/bin $D/usr/local/bin $D/etc $D/proc $D/sys $D/dev $D/tmp $D/run $D/home/rudolf $D/root \
  $D/usr/share/applications
for b in sh bash sleep setsid cat env; do p=$(command -v $b); cp -L "$p" $D/bin/$b; for l in $(ldd "$p" 2>/dev/null | grep -o '/[^ ]*'); do mkdir -p $D$(dirname $l); cp -L $l $D$l; done; done
echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' > $D/etc/passwd; echo test > $D/etc/rudolf-debian; touch $D/.rudolf-ready
# (the case's premise is the account signed in, as on the ThinkPad: rudolf-debian's acct_binds puts the account's own folder at
#  Debian's /home/rudolf -- /run/rudolf/acct-session.env, rudolfd's file -- so a prefix named /home/rudolf/.wine is the account's,
#  which the host's /home/rudolf has nowhere. Without that file rudolf-debian runs as the desktop's own user, whose /home/rudolf
#  the host has, and the folder is there after all: the case then measured nothing.)
AH=/persist/accounts/1001/acct1001; mkdir -p "$AH" /run/account/1001
printf 'USER=acct1001\nHOME=%s\nXDG_RUNTIME_DIR=/run/account/1001\nXDG_CURRENT_DESKTOP=Rudolf\n' "$AH" > /run/rudolf/acct-session.env
chown 1001:1001 "$AH"
# the account's own prefix, inside Debian only: Starport GE's folder, reached the way its launcher names it (Wine's c: link)
mkdir -p "$AH/.wine/drive_c/users/rudolf/StarportGE" "$AH/.wine/dosdevices"
ln -s ../drive_c "$AH/.wine/dosdevices/c:"
# a stand-in for Wine where the launcher's own command finds it (in /usr/local/bin, not /usr/bin, so that the Wine Gecko check --
# which asks whether Debian has /usr/bin/wine-stable -- stays out of this test): it says the folder it was started in, and what
# it was given
cat > $D/usr/local/bin/wine-stable <<'WINE'
#!/bin/sh
pwd
for a in "$@"; do printf 'arg[%s]\n' "$a"; done
WINE
chmod 755 $D/usr/local/bin/wine-stable
# Starport GE's launcher, as the ThinkPad's file has it (the same escapes: \\\\ between folders, \\ before a space)
cat > $D/usr/share/applications/starport-ge.desktop <<'DESK'
[Desktop Entry]
Type=Application
Name=Starport GE
Exec=env WINEPREFIX="/home/rudolf/.wine" wine-stable C:\\\\ProgramData\\\\Microsoft\\\\Windows\\\\Start\\ Menu\\\\Programs\\\\StarportGE\\\\Starport\\ GE.lnk
Path=/home/rudolf/.wine/dosdevices/c:/users/rudolf/StarportGE
DESK
# the same launcher with the folder gone, with .. in the Path=, and with none
cat > $D/usr/share/applications/gone.desktop <<'DESK'
[Desktop Entry]
Type=Application
Name=Gone
Exec=/usr/local/bin/wine-stable x
Path=/home/rudolf/.wine/gone
DESK
cat > $D/usr/share/applications/dots.desktop <<'DESK'
[Desktop Entry]
Type=Application
Name=Dots
Exec=/usr/local/bin/wine-stable x
Path=/home/rudolf/../etc
DESK
cat > $D/usr/share/applications/nopath.desktop <<'DESK'
[Desktop Entry]
Type=Application
Name=No Path
Exec=/usr/local/bin/wine-stable x
DESK
chown -R 200000:200000 $D; chown 1000:1000 $D/home/rudolf; chmod 1777 $D/tmp
chown -R 1001:1001 "$AH"
R="$W/rudolf-debian"; A=$($R pty k0 2>&1)   # (the sandbox started, as a Terminal tab does)
w8() { i=0; while [ $i -lt ${2:-50} ]; do eval "$1" && return 0; timeout 0.2 tail -f /dev/null; i=$((i+1)); done; return 1; }
w8 '[ -S /run/rudolf/term/k0.sock ]' 50
lnk() { printf '%s\n' "$1" | grep -qxF 'arg[C:\ProgramData\Microsoft\Windows\Start Menu\Programs\StarportGE\Starport GE.lnk]'; }
st=0; o=$($R launch starport-ge 2>&1) || st=$?
w8 '[ -s /run/rudolf/debian/starport-ge.log ]' 50
L=$(cat /run/rudolf/debian/starport-ge.log 2>/dev/null)
ok "1. Starport GE's launcher (the ThinkPad's file): its Path= is in the account's prefix, which only Debian has -- started there, Wine's c: link followed, the .lnk given to Wine as one word" \
  "$([ $st = 0 ] && printf '%s\n' "$L" | grep -qx '/home/rudolf/.wine/drive_c/users/rudolf/StarportGE' && lnk "$L" && [ ! -e /home/rudolf/.wine ] && echo 1)" \
  "status $st / host has it: $([ -e /home/rudolf/.wine ] && echo yes || echo no) / $L"
st=0; o=$($R launch gone 2>&1) || st=$?
w8 '[ -s /run/rudolf/debian/gone.log ]' 50
L=$(cat /run/rudolf/debian/gone.log 2>/dev/null)
home2() { printf '%s\n' "$1" | grep -qx '/home/rudolf' && printf '%s\n' "$1" | grep -qxF 'arg[x]'; }
ok "2. a Path= that is not there: started in the account's home, never in Debian's /" \
  "$([ $st = 0 ] && home2 "$L" && echo 1)" "status $st / $L"
st=0; o=$($R launch dots 2>&1) || st=$?
w8 '[ -s /run/rudolf/debian/dots.log ]' 50
L=$(cat /run/rudolf/debian/dots.log 2>/dev/null)
ok "3. a Path= with .. in it: the account's home, as before" \
  "$([ $st = 0 ] && home2 "$L" && echo 1)" "status $st / $L"
st=0; o=$($R launch nopath 2>&1) || st=$?
w8 '[ -s /run/rudolf/debian/nopath.log ]' 50
L=$(cat /run/rudolf/debian/nopath.log 2>/dev/null)
ok "4. no Path=: the account's home, as before" \
  "$([ $st = 0 ] && home2 "$L" && echo 1)" "status $st / $L"
$R stop >/dev/null 2>&1
echo "$P/$((P+F)) passed"; [ $F = 0 ]
EOS
