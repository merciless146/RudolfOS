#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 11, item 4): the compositor's switch by itself, before there is a compositor. First its rules
# (iso/sys/compswitch.h, asked by fixtures/compswt.c, a process each time as a start is): the order of the switches, what is a failure, how
# long it stays off, what a broken or strange state file does. Then the process and who watches it (iso/sys/compguard.h) under Xvfb with the
# tests' stand-in compositor (fixtures/compstand.inc): each way of failing seen in time, the windows on the screen after it, nothing woken
# while nothing changes.
#   sh compsw165_t.sh        needs gcc, Xvfb and libxcomposite-, libxdamage-, libxfixes-, libxrender-, libxpresent-, libxext-dev   GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); SYS=${COMPSW_SYS:-$HERE/../../sys}; T=$(mktemp -d /tmp/compsw165.XXXXXX) || exit 1; XV=; AP=; GP=
trap 'kill $GP $AP $XV 2>/dev/null; rm -rf "${T:?}"' EXIT
R=0; N=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 600)"; R=1; fi; }
eq() { ok "$1" "$([ "$2" = "$3" ] && echo 1)" "got: $2 | want: $3"; }
W="-O2 -Wall -Wextra -Werror -Wno-misleading-indentation -I$SYS -I$HERE/fixtures -DCOMP_CMDLINE=\"$T/cmdline\" -DCOMP_OFFFILE=\"$T/nocomp\" -DCOMP_BOOTID=\"$T/startid\""
XL="-lXcomposite -lXdamage -lXfixes -lXrender -lXext -lX11"
b() { o=$1; shift; gcc $W "$@" -o $T/$o $HERE/fixtures/compswt.c $XL || { echo "FAIL $o builds"; exit 1; }; }
b s '-DCOMP_BUILD=(uint32_t)atoi(getenv("BUILD"))'; b st -DCOMP_THREAD '-DCOMP_BUILD=(uint32_t)atoi(getenv("BUILD"))'; b s0 -DCOMP_CORE=0; b s1 -DCOMP_CORE=1; b g -DGUARD -DCG_LONG_S=6
export HOME=$T/h BUILD=1; F=$HOME/.rudolf-comp; mkdir $HOME; echo quiet > $T/cmdline; boot() { echo "start-$1" > $T/startid; }; boot 1; s() { $T/s "$@"; }
gone() { rm -f "${F:?}"; }; fresh() { gone; boot 1; }

# ---- the order of the switches
eq "1. nothing says otherwise: yes, and no file is made by asking" "$(s wanted)" "1 - | none"
eq "2. a build with no compositor (COMP_CORE 0): no, whatever the account says" "$($T/s0 wanted 1)" "0 not-built | none"
eq "3. a build where it is off by default (COMP_CORE 1): only when the account turned it on" "$($T/s1 wanted) $($T/s1 wanted 1)" "0 setting | none 1 - | none"
eq "4. the account's setting off" "$(s wanted 0)" "0 setting | none"
: > $T/nocomp; eq "5. root's file, before the account's setting" "$(s wanted 1)$(s wanted 0)" "0 file | none0 file | none"; unlink $T/nocomp
ln -s /nowhere $T/nocomp; eq "6. ...a link that leads nowhere counts as there" "$(s wanted 1)" "0 file | none"; unlink $T/nocomp
echo "quiet rudolf.nocomp loglevel=3" > $T/cmdline; : > $T/nocomp; eq "7. the kernel's word, before all of them" "$(s wanted 1)" "0 kernel | none"; unlink $T/nocomp
echo "rudolf.nocomp=1" > $T/cmdline; a=$(s wanted 1); echo "xrudolf.nocomp rudolf.nocompany rudolf.nocomp=0" > $T/cmdline; eq "8. ...a word of its own: =1 is it, =0 and longer words are not" "$a $(s wanted 1)" "0 kernel | none 1 - | none"; echo quiet > $T/cmdline

# ---- failures, and how long it stays off
eq "9. a run that went well leaves no failure" "$(s run ok)" "ran | k 0 0 -"
eq "10. a failure is written down" "$(s run crash)" "ran | o 1 1 crash"
eq "11. ...off for the rest of this start, however often it is asked" "$(s wanted)$(s wanted)" "0 crash | o 1 1 crash0 crash | o 1 1 crash"
boot 2; eq "12. ...and at the next start (its desktop started twice)" "$(s wanted)$(s wanted)" "0 crash | o 1 0 crash0 crash | o 1 0 crash"
boot 3; eq "13. ...tried by itself at the one after" "$(s wanted)" "1 - | o 1 0 crash"
eq "14. two failures in a row" "$(s run hang)" "ran | o 2 1 hang"
for i in 4 5 6 7 8; do boot $i; o=$(s wanted); done; eq "15. ...no longer tried by itself, five starts on" "$o" "0 hang | o 2 1 hang"
eq "16. a person asks for it again" "$(s again) $(s wanted)" "0 | a 2 0 hang 1 - | a 2 0 hang"
eq "17. ...it fails again: off until asked again" "$(s run black)$(boot 9; s wanted)$(boot 10; s wanted)" "ran | o 3 1 black0 black | o 3 1 black0 black | o 3 1 black"
BUILD=2; eq "18. another Rudolf OS: one more try, and one failure there turns it off again" "$(s wanted) $(s run crash) $(boot 11; s wanted) $(boot 12; s wanted)" "1 - | - 1 0 black ran | o 2 1 crash 0 crash | o 2 1 crash 0 crash | o 2 1 crash"; BUILD=1
fresh; s run crash >/dev/null; boot 2; s wanted >/dev/null; boot 3; eq "19. a long run that was right: the failure before it is forgotten" "$(s run long)$(s run crash)" "ran | k 0 0 -ran | o 1 1 crash"
fresh; s run crash >/dev/null; boot 2; s wanted >/dev/null; boot 3; eq "20. a short one: it is not" "$(s run ok)$(s run crash)" "ran | k 1 0 crashran | o 2 1 crash"
fresh; s run leave >/dev/null; boot 2; eq "21. the first seconds never confirmed (the computer hung, or was switched off): off at the next start" "$(s wanted)" "0 start | o 1 0 start"
boot 3; eq "22. ...tried at the one after; never confirmed again: off until asked" "$(s run leave)$(boot 4; s wanted)$(boot 5; s wanted)" "ran | t 1 0 start0 start | o 2 0 start0 start | o 2 0 start"
fresh; s run leave >/dev/null; eq "23. ...the desktop started again within the same start: off for the rest of it, and the next" "$(s wanted)$(boot 2; s wanted)$(boot 3; s wanted)" "0 start | o 1 1 start0 start | o 1 0 start1 - | o 1 0 start"
fresh; eq "24. turned off by choice in its first seconds: no failure" "$(s run stop)$(boot 2; s wanted)" "ran | - 0 0 -1 - | - 0 0 -"
eq "25. another program has the screen: no failure either" "$(s run refused)" "ran | k 0 0 -"

# ---- what Settings sees (comp_look): the same answers, and looking changes nothing (comp_wanted counts: only the desktop asks it)
l() { a=$(cat $F 2>/dev/null); o=$(s look $1); [ "$(cat $F 2>/dev/null)" = "$a" ] && echo "$o" || echo "CHANGED $o"; }
fresh; eq "25c. Settings looks: never failed; the account's setting off; confirmed; at the next start" "$(l) $(l 0) $(s run ok >/dev/null; l) $(boot 2; l)" "next - 0 | none off setting 0 | none on - 0 | k 0 0 - next - 0 | k 0 0 -"
fresh; eq "25d. ...in the compositor's first seconds: starting, and no failure is made of it" "$(s run leave >/dev/null; l) $(l)" "starting - 0 | t 0 0 - starting - 0 | t 0 0 -"
eq "25e. ...the computer started again before it was confirmed: off, not counted by looking" "$(boot 2; l)" "off start 0 | t 0 0 -"
fresh; s run crash >/dev/null; eq "25f. ...after a failure: off at this start, at the next, not at the one after; another Rudolf OS: not" "$(l)$(boot 2; l)$(boot 2; s wanted >/dev/null; l)$(boot 3; l)$(boot 1; BUILD=2 l)" "off crash 1 | o 1 1 crashoff crash 1 | o 1 1 crashoff crash 1 | o 1 0 crashnext - 1 | o 1 0 crashnext - 1 | o 1 0 crash"
fresh; s run crash >/dev/null; s again >/dev/null; s run hang >/dev/null; eq "25g. ...two in a row: off five starts on, until asked again" "$(boot 6; l)$(s again >/dev/null; l)" "off hang 2 | o 2 1 hangnext - 2 | a 2 0 hang"
fresh; eq "25h. ...refused: said for the rest of this start, not after it, and not once it was started again" "$(s run refused0; l) $(boot 2; l) $(s run stop >/dev/null; l)" "ran | - 0 0 refused
off refused 0 | - 0 0 refused next - 0 | - 0 0 refused next - 0 | - 0 0 -"
fresh; echo x > $F; : > $T/nocomp; a=$(l 1); unlink $T/nocomp; echo rudolf.nocomp > $T/cmdline; b=$(l 1); echo quiet > $T/cmdline; eq "25i. ...root's file, the kernel's word, a broken state file" "$a $b $(l)" "off file 0 | bad off kernel 0 | bad off state 0 | bad"; gone
fresh; $T/st run ok >/dev/null; a=$($T/st wanted); fresh; $T/st run stop >/dev/null; b=$($T/st wanted); fresh; $T/st run ok >/dev/null; boot 2; eq "25b. a compositor inside the desktop's own process (COMP_THREAD): the desktop gone and started again within a start is its crash; left in order, or at the computer's next start, it is not" "$a $b $($T/st wanted)" "0 crash | o 1 1 crash 1 - | - 0 0 - 1 - | k 0 0 -"
fresh; unlink $T/startid; s run crash >/dev/null; eq "26. which start this is cannot be told: it stays off" "$(s wanted)" "0 crash | o 1 1 crash"; boot 1

# ---- the state file: only ever its own, whole and small
G=$(cat $F)
bad() { eq "27. $1: off, no crash" "$(s wanted) $(s run ok)" "0 state | bad no state | bad"; }
printf '' > $F; bad "empty"; printf 'comp1 o 1' > $F; bad "cut short"; printf 'comp1 z 0 0 - 00000000 00000000 0\n' > $F; bad "a letter it does not know"
printf 'comp1 o 1 0 nonsense 00000001 00000001 1\n' > $F; bad "a reason it does not know"; printf '%s\nmore\n' "$G" > $F; bad "more after its line"; printf 'comp1 o 1 0 crash 00000001 00000001 1\n\0' > $F; bad "a zero byte in it"
head -c 5000000 /dev/zero | tr '\0' 9 > $F; bad "5 MB long"; head -c 150 /dev/urandom > $F; bad "noise"; gone; echo "$G" > $T/other; ln -s $T/other $F; bad "a link"; gone; ln $T/other $F; bad "a second name of another file"; gone
mkfifo $F; bad "a pipe (it does not wait for it)"; gone; mkdir $F; bad "a folder"; rmdir $F; echo "$G" > $F; chmod 666 $F; bad "one that others may write"; chmod 644 $F
[ "$(id -u)" = 0 ] && { chown 1234 $F; bad "another user's"; chown 0 $F; }
eq "28. ...and a person who asks for it again gets it back" "$(printf x > $F; s again) $(s wanted)" "0 | a 0 0 - 1 - | a 0 0 -"
gone; echo keep > $T/other; ln -s $T/other $F; s again >/dev/null; ok "29. ...a link is replaced, what it leads to is not touched" "$([ ! -L $F ] && [ "$(cat $T/other)" = keep ] && echo 1)" "$(ls -la $F) $(cat $T/other)"
fresh; ln -s $T/other $F.new; s run ok >/dev/null; ok "30. ...nor what a link in the new file's place leads to" "$([ "$(cat $T/other)" = keep ] && [ "$(stat -c %a $F)" = 644 ] && [ ! -e $F.new ] && echo 1)" "$(ls -la $HOME) $(cat $T/other)"
fresh; mkdir $F.new; eq "31. it cannot be written down: it does not start" "$(s run ok)" "not started | none"; rmdir $F.new
ok "32. every reason has plain words" "$(for w in kernel file setting state crash hang black start memory error slow refused; do [ -n "$(s words $w)" ] || echo no; done | grep -q no || echo 1)"

[ -n "$COMPSW_RULES" ] && { echo "$N checks"; exit $R; }   # (the rules alone: compsw165_out.sh)

# ---- the keeper and the stand-in, under Xvfb
n=95; while [ -e /tmp/.X11-unix/X$n ] || [ -e /tmp/.X$n-lock ]; do n=$((n+1)); done
gcc -O2 -w -o $T/proto $HERE/fixtures/compproto.c -lXpresent $XL || { echo "FAIL compproto builds"; exit 1; }
Xvfb :$n -screen 0 800x600x24 -nolisten tcp >/dev/null 2>&1 & XV=$!; i=0; while [ ! -e /tmp/.X11-unix/X$n ] && [ $i -lt 100 ]; do timeout 0.1 tail -f /dev/null; i=$((i+1)); done
export DISPLAY=:$n; $T/proto --comp off --spawn 3 --load type --secs 600 >/dev/null 2>&1 & AP=$!; timeout 1.5 tail -f /dev/null
M=$HOME/compstand; at() { timeout 5 $T/proto --probe 5,5 400,300; }
# run WORD SECS: the stand-in told WORD: what the keeper said (o) and the screen 5 s after the start and at the end (m, e)
run() { echo $1 > $M; $T/g guard $2 > $T/said & GP=$!; timeout 5 tail -f /dev/null; m=$(at); wait $GP; GP=; o=$(tr '\n' ' ' < $T/said); timeout 0.5 tail -f /dev/null; e=$(at); }
# (the look begins 3 s after the start and may take 3 s itself, CG_LOOK_S: on a slow runner the first one of a run took 2. Never before 3 s, and the second word after the first)
run ok 9; ok "33. it draws: the picture looked at after 3 s and right (told at $(echo "$o" | cut -d' ' -f2)), and once more later; its square on the screen, the windows as they were" "$(echo "$o$m" | grep -qE '^K [3-6] L [67] 00c853 3050c0$' && echo 1)" "$o$m"
eq "34. ...the desktop ends: it ends too, and the windows are on the screen" "$e $(for p in $(pgrep -x rudolf-comp); do grep -q "^State:.Z" /proc/$p/status 2>/dev/null || echo $p; done | wc -l)" "000000 3050c0 0"
fail() { ok "35. $1: seen within $3 s ($o), and the windows are on the screen by themselves" "$([ "$(echo $o | cut -d' ' -f1)" = "$2" ] && [ "$(echo $o | wc -w)" = 2 ] && [ "$(echo $o | cut -d' ' -f2)" -le $3 ] && [ "$e" = "000000 3050c0" ] && echo 1)" "said: $o| screen: $e"; }
run crash 6; fail "a crash" crash 1; run exit 6; fail "ends by itself" error 1; run hang 7; fail "takes the screen and hangs" start 4
run nopaint 8; fail "takes the screen and sleeps over it" start 5; run black 7; fail "says it draws, and all is black" black 4; run leak 6; fail "takes too much memory" memory 4; run grab 10; fail "holds the X server" hang 8; run refuse 6; fail "refused" refused 3
echo ok > $M; $T/g guard 14 > $T/said & GP=$!; timeout 5 tail -f /dev/null; echo hang > $M; wait $GP; GP=; o=$(tail -1 $T/said); ok "36. it hangs later, while something changes: seen within 7 s ($o; told at 5)" "$([ "${o% *}" = hang ] && [ "${o#* }" -le 12 ] && echo 1)" "$(cat $T/said)"
kill $AP; wait $AP 2>/dev/null; $T/proto --comp off --spawn 3 --load idle --secs 600 >/dev/null 2>&1 & AP=$!; timeout 1.5 tail -f /dev/null
echo ok > $M; $T/g guard 16 > $T/said & GP=$!; timeout 9 tail -f /dev/null; K=$(pgrep -P $GP); C=$(pgrep -P $K); sw() { cat /proc/$K/status /proc/$C/status | awk '/ctxt/ {n += $2} END {print n}'; }; a=$(sw); timeout 5 tail -f /dev/null; z=$(sw); wait $GP; GP=
ok "37. nothing changes on the screen: neither of the two processes wakes once in 5 s" "$([ -n "$a" ] && [ "$a" = "$z" ] && echo 1)" "$a -> $z ($K $C)"
echo "$N checks"; exit $R
