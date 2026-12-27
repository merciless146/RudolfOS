#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 6, item 6): the desktop before background work (desktop-first), on this computer's own kernel: the share of the
# session it starts, what inherits it and what does not, that nobody else can take it, and that nothing it cannot set stops the desktop;
# then how the session starts the three engines with it. What it gains is timed by lag165_q.py (part "first").
#   sh first165_t.sh      root (or sudo without a password) for 1 to 6; busybox, where there is one, stands for Rudolf OS's own setsid and renice
cd "$(dirname "$0")"; R=../../sys/root/usr/lib/rudolf; F=$PWD/$R/desktop-first; S=$R/session; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; P=0; N=0
ok() { N=$((N+1)); if [ "$2" = 0 ]; then P=$((P+1)); echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 400)"; fi; }
if [ "$(id -u)" = 0 ]; then AS=; NOBODY="setpriv --reuid 65534 --regid 65534 --clear-groups"; else sudo -n true 2>/dev/null && AS="sudo -n"; NOBODY=; fi
SS=setsid; RN=renice; BB=$(command -v busybox) && { printf '#!/bin/sh\nexec %s setsid "$@"\n' "$BB" > $T/setsid; printf '#!/bin/sh\nexec %s renice "$@"\n' "$BB" > $T/renice; chmod 755 $T $T/setsid $T/renice; SS=$T/setsid; RN=$T/renice; }
ag() { sed 's/.*nice //'; }
if { [ "$(id -u)" = 0 ] || [ -n "$AS" ]; } && [ "$(cat /proc/sys/kernel/sched_autogroup_enabled 2>/dev/null)" = 1 ]; then
	o=$($AS $SS sh $F run sh -c 'cat /proc/self/autogroup; sh -c "cat /proc/self/autogroup"; setsid -w cat /proc/self/autogroup; nice' | ag | tr '\n' ' ')
	ok "1. the desktop's session has the share of -5, what it starts too; a session started from it has the ordinary one, and nobody's own priority changes" "$([ "$o" = "-5 -5 0 0 " ]; echo $?)" "$o"
	o=$($AS sh -c "$SS sh $F run sh -c 'echo \$\$; exec timeout 5 tail -f /dev/null' > $T/pid & echo \$!; timeout 1 tail -f /dev/null; cat $T/pid; kill \$!; timeout 0.5 tail -f /dev/null; kill -0 \$! 2>/dev/null && echo still" | tr '\n' ' ')
	set -- $o; ok "2. the process the session waits for is the desktop's own (its number the same, ended when it is ended)" "$([ -n "$1" ] && [ "$1" = "$2" ] && [ -z "$3" ]; echo $?)" "$o"
	o=$($NOBODY setsid -w sh -c "sh $F run sh -c 'cat /proc/self/autogroup'; echo -5 > /proc/self/autogroup" 2>&1 | tr '\n' ' ')
	ok "3. an ordinary user cannot take it: the program still starts, at the ordinary share" "$(case "$o" in *"nice 0 "*) echo "$o" | grep -q 'nice -5'; [ $? = 1 ];; *) false;; esac; echo $?)" "$o"
	timeout 20 tail -f /dev/null & A=$!; timeout 20 tail -f /dev/null & B=$!; $AS env DF_RENICE=$RN sh $F also $A 99999999 $B; r=$?; o=$(awk '{print $19}' /proc/$A/stat /proc/$B/stat | tr '\n' ' ')
	$AS env DF_RENICE=$RN sh $F also $A; o="$o$(awk '{print $19}' /proc/$A/stat)"; kill $A $B
	ok "4. the X server and rudolf-display: priority -5, a missing one passed over, set and not added to when done again" "$([ $r = 0 ] && [ "$o" = "-5 -5 -5" ]; echo $?)" "$r $o"
	o=$($AS env DF_PROC=$T/none sh $F run echo started); ok "5. a kernel without it: the desktop starts all the same, nothing said" "$([ "$o" = started ]; echo $?)" "$o"
	mkdir -p $T/cg; o=$($AS sh -c "$SS sh $F run sh -c 'echo \$\$ > $T/cg/cgroup.procs; exec timeout 6 tail -f /dev/null' & timeout 1 tail -f /dev/null; p=\$(cat $T/cg/cgroup.procs); for w in on off; do DP_CGROUP=$T/cg DP_RENICE=$RN DP_RUNF=$T/f sh $PWD/$R/desktop-priority \$w >/dev/null; cat /proc/\$p/autogroup; awk '{print \$19}' /proc/\$p/stat; done; kill \$p" | ag | tr '\n' ' ')
	ok "6. Task Manager by Ctrl+Alt+Del: -10 for both, and back to -5 and 0 when it is closed" "$([ "$o" = "-10 -10 -5 0 " ]; echo $?)" "$o"
else echo "SKIP 1 to 6: needs root and a kernel with autogroup"; fi
sh $F also >/dev/null; a=$?; sh $F run >/dev/null 2>&1; b=$?; sh $F bad >/dev/null; ok "7. nothing to do, no command, anything else" "$([ "$a$b$?" = 022 ]; echo $?)" "$a $b"
ok "8. the session starts the three engines with it, and only them" "$([ "$(grep -c '^	*\$FIRST ' $S)" = 3 ] && grep -q '^		\$FIRST su .*/usr/bin/rudolf-native --rudolf-kiosk' $S && grep -q '^		\$FIRST su .*/usr/bin/rudolf-webkit --rudolf-kiosk' $S && grep -q '^	\$FIRST \$POLNS su .*/opt/chromium/chrome --rudolf-kiosk' $S; echo $?)"
ok "9. ...in a session of their own, where the file is there; then the X server and rudolf-display" "$(grep -q 'FIRST=; \[ -x /usr/lib/rudolf/desktop-first \] && FIRST="setsid /usr/lib/rudolf/desktop-first run"' $S && sed -n '/^	B=\$!$/{n;p;}' $S | grep -q '^	\[ -n "\$FIRST" \] && /usr/lib/rudolf/desktop-first also \$XPID \$DISP$'; echo $?)"
ok "10. nothing real-time in either file" "$(! grep -vE '^#' $F $R/desktop-priority | grep -qE 'chrt|FIFO|SCHED_'; echo $?)"
echo "$P/$N passed"; [ $P = $N ]
