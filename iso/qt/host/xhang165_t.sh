#!/bin/sh
# 1.6.5 (the owner's Asus, 2026-12-31): an X server that makes its socket and then stands still is not waited for without end: the software
# display comes up instead, with the reason. The session's own start_gpu, x_gone, xd, x_allow and display_up, with a stand-in Xorg and
# rudolf-display; no display of this computer is touched.   sh xhang165_t.sh       GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); S=$HERE/../../sys/root/usr/lib/rudolf/session; T=$(mktemp -d); trap 'pkill -P $$ 2>/dev/null; rm -rf $T' EXIT; N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else F=$((F+1)); echo "FAIL $1 - $(echo "$3" | head -c 600)"; fi; }
mkdir -p $T/bin $T/run $T/x
for f in xd x_allow x_start x_ended x_said x_as_root x_as_it_is xorg_go start_gpu x_gone sysext_ok; do sed -n "/^$f() {.*}\$/p;/^$f() {[^}]*\$/,/^}/p" $S; done | sed "s|/tmp/.X11-unix/X0|$T/x/X0|g; s|/tmp/.X0-lock|$T/x/lock|g; s|/run/rudolf|$T/run|g; s|/usr/lib/rudolf/|$T/lib/|g" > $T/fn
printf '#!/bin/sh\n[ "$(cat %s/how)" = nosock ] && exit 1\n: > %s/x/X0; echo "glamor initialized" > %s/run/Xorg.log; [ "$(cat %s/how)" = stub ] && trap "" TERM; exec tail -f /dev/null\n' $T $T $T $T > $T/bin/Xorg
printf '#!/bin/sh\n[ "$1" = --xuser ] && { shift; exec "$@"; }   # (1.6.5, as its own user: xuser165_t.sh tries that)\necho "$1" >> %s/asked\ncase "$(cat %s/how):$1" in *:--xlog|*:--xback) exit 0;; hang:--x*|stub:--x*|late:--mode|late:--arrange) exec tail -f /dev/null;; slow:--x*) while [ $(($(date +%%s) - $(stat -c %%Y %s/x/X0))) -lt 4 ]; do timeout 0.2 tail -f /dev/null; done;; late:--xsize) [ -e %s/once ] && exec tail -f /dev/null; : > %s/once;; esac\n[ "$1" = --xsize ] && { [ -n "$XAUTHORITY" ] || [ -e %s/given ] || exit 2; echo "1920 1080"; }\n[ "$1" = --xallow ] && echo given >> %s/given\nexit 0\n' $T $T $T $T $T $T $T > $T/bin/rudolf-display
chmod 755 $T/bin/*
cat > $T/go <<X
PATH=$T/bin:\$PATH; XD_T=1; XD_FIRST=\${FIRST:-2}; RES=auto; FPS=60; RCMD=/dev/null; st() { :; }; x_auth() { XAUTH=x; XAUTHF=$T/cookie; }; keys_evdev() { :; }
. $T/fn
rudolfd() { :; }; XAS=; MODE=soft; start_gpu; r=\$?; echo "\$r|\$MODE|\$W|\$REASON|\$(kill -0 \$XPID 2>/dev/null && echo runs || echo gone)"; kill \$XPID 2>/dev/null
X
go() { echo $1 > $T/how; rm -f $T/once $T/x/* $T/asked $T/given $T/run/x-hung; t0=$(date +%s); o=$(timeout 40 sh $T/go 2>/dev/null | grep '|'); t=$(($(date +%s) - t0)); }
go good; ok "1. an X server that answers: the card's display, as before" "$([ "${o%%|glamor*}" = "0|gpu|1920||runs" ] && echo 1)" "$o"
go hang; ok "2. one that made its socket and stands still: given up in time ($t s), ended, and why" "$([ "$o" = "1|soft||Xorg started but did not answer (see $T/run/Xorg.log)|gone" ] && [ $t -lt 15 ] && echo 1)" "$o"
go late; ok "3. one that stops as the screen is set ($t s): the same" "$([ "$o" = "1|soft||Xorg stopped answering as it started|gone" ] && [ $t -lt 20 ] && echo 1)" "$o"
go nosock; ok "4. one that does not start: as before" "$([ "$o" = "1|soft||Xorg did not start (see $T/run/Xorg.log)|gone" ] && echo 1)" "$o"
# (the review of this, 2026-12-31) an X server that is only slow: the first question has more time, and the desktop's users are given the display
FIRST=8; export FIRST; go slow; ok "5. one that is slow with the card at its first start and then well ($t s): the card's display, and its users may use it" "$([ "${o%%|glamor*}" = "0|gpu|1920||runs" ] && [ -s $T/given ] && echo 1)" "$o given: $(cat $T/given 2>&1)"; unset FIRST
# one that takes 3 s to go once it is ended (busy in the card's driver): while it is there it holds the display's name (its abstract socket), and Xvfb
# ends at once: "Cannot establish any listening sockets". The software display is started only when it has gone
sed -i "2i kill() { if [ \"\$1\" = -9 ]; then ( timeout 3 tail -f /dev/null; command kill -9 \$2 ) 2>/dev/null & else command kill \"\$@\"; fi; }" $T/go
go stub; ok "6. one that goes only some seconds after it is ended ($t s): waited for" "$([ "$o" = "1|soft||Xorg started but did not answer (see $T/run/Xorg.log)|gone" ] && echo 1)" "$o"; sed -i 2d $T/go
# an extension on its first try, and an X server that stood still: the software display's desktop is not that extension's success
mkdir -p $T/lib $T/run/ext; printf '#!/bin/sh\necho "$1" >> %s/sx\n' $T > $T/lib/sysext; chmod 755 $T/lib/sysext; : > $T/run/ext/state; : > $T/run/heartbeat
sx() { rm -f $T/sx $T/run/ext/.good; sh -c ". $T/fn; sysext_ok; sysext_ok"; cat $T/sx 2>/dev/null; }
go hang; r=$(sx); ok "7. ...the desktop answers on the software display: the extensions on trial are not called good" "$([ "$r" = unanswered ] && echo 1)" "$r"
go good; r=$(sx); ok "...and are when the card's display answered" "$([ "$r" = good ] && echo 1)" "$r"
echo "$((N-F))/$N passed"; [ $F = 0 ]
