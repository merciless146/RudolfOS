#!/bin/sh
# 1.6.5 (the owner's Asus, 2026-12-31): an X server that makes its socket and then stands still is not waited for without end: the software
# display comes up instead, with the reason. The session's own start_gpu, x_gone, xd, x_allow and display_up, with a stand-in Xorg and
# rudolf-display; no display of this computer is touched.   sh xhang165_t.sh       GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); S=$HERE/../../sys/root/usr/lib/rudolf/session; T=$(mktemp -d); trap 'pkill -P $$ 2>/dev/null; rm -rf $T' EXIT; N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else F=$((F+1)); echo "FAIL $1 - $(echo "$3" | head -c 600)"; fi; }
mkdir -p $T/bin $T/run $T/x
for f in xd x_allow start_gpu x_gone; do sed -n "/^$f() {.*}\$/p;/^$f() {[^}]*\$/,/^}/p" $S; done | sed "s|/tmp/.X11-unix/X0|$T/x/X0|g; s|/tmp/.X0-lock|$T/x/lock|g; s|/run/rudolf|$T/run|g; s|/usr/lib/rudolf/|$T/lib/|g" > $T/fn
printf '#!/bin/sh\n[ "$(cat %s/how)" = nosock ] && exit 1\n: > %s/x/X0; echo "glamor initialized" > %s/run/Xorg.log; exec tail -f /dev/null\n' $T $T $T > $T/bin/Xorg
printf '#!/bin/sh\necho "$1" >> %s/asked\ncase "$(cat %s/how):$1" in hang:--x*|late:--mode|late:--arrange) exec tail -f /dev/null;; late:--xsize) [ -e %s/once ] && exec tail -f /dev/null; : > %s/once;; esac\n[ "$1" = --xsize ] && echo "1920 1080"\nexit 0\n' $T $T $T $T > $T/bin/rudolf-display
chmod 755 $T/bin/*
cat > $T/go <<X
PATH=$T/bin:\$PATH; XD_T=1; RES=auto; FPS=60; RCMD=/dev/null; st() { :; }; x_auth() { XAUTH=; XAUTHF=/dev/null; }; keys_evdev() { :; }
. $T/fn
MODE=soft; start_gpu; r=\$?; echo "\$r|\$MODE|\$W|\$REASON|\$(kill -0 \$XPID 2>/dev/null && echo runs || echo gone)"; kill \$XPID 2>/dev/null
X
go() { echo $1 > $T/how; rm -f $T/once $T/x/* $T/asked; t0=$(date +%s); o=$(timeout 40 sh $T/go 2>/dev/null | grep '|'); t=$(($(date +%s) - t0)); }
go good; ok "1. an X server that answers: the card's display, as before" "$([ "${o%%|glamor*}" = "0|gpu|1920||runs" ] && echo 1)" "$o"
go hang; ok "2. one that made its socket and stands still: given up in time ($t s), ended, and why" "$([ "$o" = "1|soft||Xorg started but did not answer (see $T/run/Xorg.log)|gone" ] && [ $t -lt 15 ] && echo 1)" "$o"
go late; ok "3. one that stops as the screen is set ($t s): the same" "$([ "$o" = "1|soft||Xorg stopped answering as it started|gone" ] && [ $t -lt 20 ] && echo 1)" "$o"
go nosock; ok "4. one that does not start: as before" "$([ "$o" = "1|soft||Xorg did not start (see $T/run/Xorg.log)|gone" ] && echo 1)" "$o"
echo "$((N-F))/$N passed"; [ $F = 0 ]
