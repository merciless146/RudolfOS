#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 6, item 6): the desktop before background work (desktop-first), on this computer's own kernel: the priority
# it starts with, what takes it over, that nobody else can take it, and that nothing it cannot set stops the desktop; then how the session
# starts the three engines with it. What it gains is timed by lag165_q.py (part "first").
#   sh first165_t.sh      root (or sudo without a password) for 1 to 5; BusyBox, where there is one, stands for Rudolf OS's own renice
cd "$(dirname "$0")"; R=../../sys/root/usr/lib/rudolf; F=$PWD/$R/desktop-first; S=$R/session; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; P=0; N=0
ok() { N=$((N+1)); if [ "$2" = 0 ]; then P=$((P+1)); echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 400)"; fi; }
if [ "$(id -u)" = 0 ]; then AS=; NOBODY="setpriv --reuid 65534 --regid 65534 --clear-groups"; else sudo -n true 2>/dev/null && AS="sudo -n"; NOBODY=; fi
RN=renice; BB=$(command -v busybox) && { printf '#!/bin/sh\nexec %s renice "$@"\n' "$BB" > $T/renice; chmod 755 $T $T/renice; RN=$T/renice; }
if [ "$(id -u)" = 0 ] || [ -n "$AS" ]; then
	o=$($AS env DF_RENICE=$RN sh $F run sh -c 'nice; sh -c nice; setsid -w nice; echo "$0 $1"' 'a b' 'c"d' | tr '\n' ' ')
	ok "1. the desktop starts at -5, and so does all it starts; its command as it was given" "$([ "$o" = '-5 -5 -5 a b c"d ' ]; echo $?)" "$o"
	o=$($AS sh -c "DF_RENICE=$RN sh $F run sh -c 'echo \$\$; exec timeout 5 tail -f /dev/null' > $T/pid & echo \$!; timeout 1 tail -f /dev/null; cat $T/pid; nice; kill \$!; timeout 0.5 tail -f /dev/null; kill -0 \$! 2>/dev/null && echo still" | tr '\n' ' ')
	set -- $o; ok "2. the process the session waits for is the desktop's own (its number the same, ended when it is ended); the session itself stays at 0" "$([ -n "$1" ] && [ "$1" = "$2" ] && [ "$3" = 0 ] && [ -z "$4" ]; echo $?)" "$o"
	o=$($NOBODY sh $F run nice 2>&1); ok "3. an ordinary user cannot take it: the program still starts, at 0" "$([ "$o" = 0 ]; echo $?)" "$o"
	timeout 20 tail -f /dev/null & A=$!; timeout 20 tail -f /dev/null & B=$!; $AS env DF_RENICE=$RN sh $F also $A 99999999 $B; r=$?; o=$(awk '{print $19}' /proc/$A/stat /proc/$B/stat | tr '\n' ' ')
	$AS env DF_RENICE=$RN sh $F also $A; o="$o$(awk '{print $19}' /proc/$A/stat)"
	ok "4. the X server and rudolf-display: -5, a missing one passed over, set and not added to when done again" "$([ $r = 0 ] && [ "$o" = "-5 -5 -5" ]; echo $?)" "$r $o"
	mkdir -p $T/cg; echo $A > $T/cg/cgroup.procs; o=; for w in on off; do $AS env DP_CGROUP=$T/cg DP_RENICE=$RN DP_RUNF=$T/f sh $R/desktop-priority $w >/dev/null; o="$o$(awk '{print $19}' /proc/$A/stat) "; done; kill $A $B
	ok "5. Task Manager by Ctrl+Alt+Del: -10, and back to -5 when it is closed" "$([ "$o" = "-10 -5 " ]; echo $?)" "$o"
else echo "SKIP 1 to 5: they need root"; fi
o=$(DF_RENICE=$T/none sh $F run echo started 2>&1); ok "6. no renice at all: the desktop starts all the same, nothing said" "$([ "$o" = started ]; echo $?)" "$o"
sh $F also >/dev/null; a=$?; sh $F run >/dev/null 2>&1; b=$?; sh $F bad >/dev/null; ok "7. nothing to do, no command, anything else" "$([ "$a$b$?" = 022 ]; echo $?)" "$a $b"
ok "8. the session starts the three engines with it, and only them" "$([ "$(grep -c '^	*\$FIRST ' $S)" = 3 ] && grep -q '^		\$FIRST su .*/usr/bin/rudolf-native --rudolf-kiosk' $S && grep -q '^		\$FIRST su .*/usr/bin/rudolf-webkit --rudolf-kiosk' $S && grep -q '^	\$FIRST \$POLNS su .*/opt/chromium/chrome --rudolf-kiosk' $S; echo $?)"
ok "9. ...where the file is there; then the X server and rudolf-display" "$(grep -q 'FIRST=; \[ -x /usr/lib/rudolf/desktop-first \] && FIRST="/usr/lib/rudolf/desktop-first run"' $S && sed -n '/^	B=\$!$/{n;p;}' $S | grep -q '^	\[ -n "\$FIRST" \] && /usr/lib/rudolf/desktop-first also \$XPID \$DISP$'; echo $?)"
ok "10. nothing real-time in either file" "$(! grep -vE '^#' $F $R/desktop-priority | grep -qE 'chrt|FIFO|SCHED_'; echo $?)"
echo "$P/$N passed"; [ $P = $N ]
