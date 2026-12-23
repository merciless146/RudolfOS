#!/bin/sh
# 1.6.4 (the owner's Vivobook, 2026-12-22: "picture files do not appear in file explorer after the computer is restarted"): the
# account's Downloads was taken for the downloads' store, so the tidy at sign-in (dl_store_tidy) saw every file as a copy of itself
# and deleted it. That came of two sign-ins at the same moment (each window of the native desktop signs in), or of a sign-in with an
# earlier one's folders still bound: home_unbind took off one bind of each folder, or none, and dl_store_bind bound the account's own
# Downloads as the store. Here, with the real drives-home (rudolfd's own code) and made-up files, in a mount namespace of its own:
# whatever the order, no file of the account's is ever deleted, and the store is the store.
# Needs root and gcc.   sh dltidy164_t.sh [an older drives-home, to see it fail]
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$DLT_INNER" ] && exec env DLT_INNER=1 unshare -m --propagation private sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; T=$(mktemp -d /tmp/dltidy164.XXXXXX); trap 'rm -rf $T' EXIT
P=$T/p; mkdir -p $P /persist /home/rudolf /run; mount -t tmpfs none /run; mount -t tmpfs none $P; mkdir -p $P/accounts $P/home/rudolf /run/rudolf; mount --bind $P /persist; mount --bind $P/home/rudolf /home/rudolf
BIN=${1:-$T/drives-home}; [ -n "$1" ] || gcc -O1 -w -o $BIN $SYS/rudolf-drives-home.c -lz || { echo "FAIL build"; exit 1; }
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | tr '\n' ' ' | head -c 500)"; F=$((F+1)); fi; }
A=uTest1; AD=/persist/accounts/$A; for d in Documents Pictures Music Videos Desktop Downloads .Trash; do mkdir -p $AD/$d; done
STORE=$P/home/rudolf/Downloads; mkdir -p $STORE
fill() { for i in 1 2 3; do echo "photo $i" > "$AD/Downloads/photo $i.jpg"; done; echo doc > $AD/Documents/a.txt; }
there() { [ "$(ls $AD/Downloads | grep -c '^photo')" = 3 ] && [ -f $AD/Documents/a.txt ] && echo 1; }
ino() { stat -c %i "$1" 2>/dev/null; }
store_ok() { [ "$(ino /run/rudolf/dl)" = "$(ino $STORE)" ] && [ "$(ino /home/rudolf/Downloads)" = "$(ino $AD/Downloads)" ] && echo 1; }
seen() { ls -la $AD/Downloads; ls /run/rudolf/dl/; grep -c Downloads /proc/self/mountinfo; }
bind() { $BIN bind $A 1000 >>$T/log 2>&1; }
clear() { while umount -l /home/rudolf/Downloads 2>/dev/null; do :; done; for d in Documents Pictures Music Videos Desktop; do while umount -l /home/rudolf/$d 2>/dev/null; do :; done; done; while umount -l /run/rudolf/dl 2>/dev/null; do :; done; rm -f /run/rudolf/home-session; }

fill; $BIN store; bind; ok "1. a sign-in: the store and the account's Downloads each in their place, nothing deleted" "$(there)$(store_ok | sed 's/1//')" "$(seen)"
bind; bind; ok "2. signed in again, twice: the same" "$([ "$(there)$(store_ok)" = 11 ] && echo 1)" "$(seen)"
rm -f /run/rudolf/home-session; bind; ok "3. signed in again with the session's record gone and its folders still bound: nothing deleted, the store is the store" "$([ "$(there)$(store_ok)" = 11 ] && echo 1)" "$(seen)"
fill; clear; $BIN store; bind; mount --bind $AD/Downloads /home/rudolf/Downloads; bind
ok "4. Downloads bound twice, one over the other: the same" "$([ "$(there)$(store_ok)" = 11 ] && echo 1)" "$(seen)"
fill; bad=0; clear; $BIN store; k=0; while [ $k -lt 40 ]; do k=$((k+1)); bind & bind & bind & wait; [ "$(there)" = 1 ] || { bad=$((bad+1)); fill; }; done
ok "5. three sign-ins at the same moment, 40 times: nothing deleted, once" "$([ $bad = 0 ] && echo 1)" "files deleted in $bad of 40"
bind; ok "6. ...and the store and Downloads in their places after them, each folder bound once" "$([ "$(store_ok)" = 1 ] && [ "$(awk '$5=="/home/rudolf/Downloads"' /proc/self/mountinfo | wc -l)" = 1 ] && [ "$(awk '$5=="/run/rudolf/dl"' /proc/self/mountinfo | wc -l)" = 1 ] && echo 1)" "$(grep rudolf /proc/self/mountinfo)"
# the store already wrongly the account's (as an older version left it), before anything is put right
fill; clear; mkdir -p /run/rudolf/dl; mount --bind $AD/Downloads /run/rudolf/dl; mount --bind $AD/Downloads /home/rudolf/Downloads; echo $A > /run/rudolf/home-session; bind
ok "7. the store bound to the account's Downloads by an older version: nothing deleted, put right" "$([ "$(there)$(store_ok)" = 11 ] && echo 1)" "$(seen)"
# what the tidy is for still works: a real copy in the store goes, another file moves in
echo "photo 1" > "$STORE/photo 1.jpg"; echo new > "$STORE/from-linux.txt"; bind
ok "8. a real second copy in the store is still tidied, a Linux app's file moved in, the account's own kept" "$([ "$(there)" = 1 ] && [ ! -e "$STORE/photo 1.jpg" ] && [ "$(cat $AD/Downloads/from-linux.txt)" = new ] && echo 1)" "$(seen)"
# a second name of the same file (a hard link) is not a copy
ln "$AD/Downloads/photo 2.jpg" "$STORE/photo 2.jpg" 2>/dev/null && { bind; ok "9. the same file under two names is never deleted" "$(there)" "$(seen)"; }
mkdir -p $AD/Downloads/.incoming $AD/Downloads/.quarantine; bind; ok "10. the store's hidden folders left in the account's Downloads by the mix-up go, when empty" "$([ ! -e $AD/Downloads/.incoming ] && [ ! -e $AD/Downloads/.quarantine ] && [ -d $STORE/.incoming ] && echo 1)" "$(ls -A $AD/Downloads)"
echo x > $T/x; mkdir -p $AD/Downloads/.quarantine; echo held > $AD/Downloads/.quarantine/f; bind; ok "11. ...and stay, when something is in them" "$([ "$(cat $AD/Downloads/.quarantine/f)" = held ] && echo 1)"
clear; umount /home/rudolf /persist $P 2>/dev/null
echo "$((N-F))/$N passed"; [ $F = 0 ]
