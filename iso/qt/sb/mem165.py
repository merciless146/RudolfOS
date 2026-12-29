# 1.6.5 (docs/plan-1.6.5.md Part 6, item 6; the numbers: docs/latency-1.6.5.md): the native desktop while the memory is short: part "memory" of
# lag165_q.py. Programs of k161/kload.c take more than there is (pages of a browser, a game, a call), so that some of everything is in the
# compressed swap. Two things are timed, by latprobe: what a person finds who comes back after 25 s of leaving the desktop alone (the Start menu,
# a letter in Notepad), and the usual inputs one after another. Beside it the memory's stalls, the game's slow frames and the call's late periods.
# Each WAY is set anew on the running system, in turns, there and back: "comp" the compressor of the compressed swap, "low" what the group of the
# X server and rudolf-display keeps (MiB; 0: nothing, as before). Everything is read back from the swap between two turns.
#   GPL-2.0-or-later.
import re, json, time
import lagcases as L

TURN = r'''#!/bin/sh
# turn WAY COMP LOW OVER   (over: MiB asked for beyond what is available)
W=$1; COMP=$2; LOW=$3; OVER=$4; K=/tmp/kload; G=/sys/fs/cgroup; Z=/sys/block/zram0; GAME=1200
LP="/tmp/load165 first /tmp/latprobe --lock --nap 1"; export DISPLAY=:0 XAUTHORITY=/run/rudolf/xauth
vs() { awk -v k="$1" '$1==k{print $2}' /proc/vmstat; }; psi() { sed -n "s/^$1 .*total=\([0-9]*\).*/\1/p" /proc/pressure/memory; }
pkill -f "^$K"; sleep 2; swapoff /dev/zram0; echo 1 > $Z/reset; echo $COMP > $Z/comp_algorithm || echo "REFUSED $COMP"
echo $(($(awk '/^MemTotal:/{print $2}' /proc/meminfo) * 1024)) > $Z/disksize; mkswap /dev/zram0 >/dev/null; swapon -p 100 /dev/zram0
[ -e $G/screen/memory.low ] && echo $((LOW * 1048576)) > $G/screen/memory.low
echo 3 > /proc/sys/vm/drop_caches; sleep 3; A=$(awk '/^MemAvailable:/{print int($2/1024)}' /proc/meminfo)
echo "conf comp=$(sed 's/.*\[\(.*\)\].*/\1/' $Z/comp_algorithm) screen_low=$(cat $G/screen/memory.low 2>/dev/null) screen_now=$(cat $G/screen/memory.current 2>/dev/null) desktop_low=$(cat $G/desktop/memory.low) desktop_now=$(cat $G/desktop/memory.current) available=$A swappiness=$(cat /proc/sys/vm/swappiness)"
eval "$LP --name free-key --n 5 $KEY"
T=$(( (A + OVER - GAME) / 4 )); OOM=$(vs oom_kill); touch /run/rudolf/memguard.log; ML=$(wc -l < /run/rudolf/memguard.log)
for i in 1 2 3 4; do (setsid sh -c "echo 0 > /proc/self/oom_score_adj; exec $K tabs $T" >/dev/null 2>&1 </dev/null &); sleep 2; done
(setsid sh -c "echo 0 > /proc/self/oom_score_adj; exec $K game $GAME 290" > /tmp/game.out 2>&1 </dev/null &); sleep 12; (setsid $K call 270 > /tmp/call.out 2>&1 </dev/null &); sleep 15
F=$(psi full); S=$(psi some); I=$(vs pswpin); O=$(vs pswpout); X=$(sed -n 's/^workingset_refault_anon //p' $G/screen/memory.stat 2>/dev/null); XF=$(sed -n 's/^workingset_refault_file //p' $G/screen/memory.stat 2>/dev/null); D=$(sed -n 's/^workingset_refault_anon //p' $G/desktop/memory.stat); DF=$(sed -n 's/^workingset_refault_file //p' $G/desktop/memory.stat); U=$(cut -d' ' -f1 /proc/uptime)
# (what a person finds who comes back)
eval "$LP --name back-key --each --n 3 --idle 25000 --limit 20000 $BACKKEY"
eval "$LP --name back-menu --each --n 4 --idle 25000 --limit 20000 $BACKMENU"
echo "swapped $(for p in $(cat /sys/fs/cgroup/desktop/cgroup.procs) $(pgrep -x "Xorg|Xvfb|rudolf-display"); do for n in $(cat /proc/$p/comm | tr -d " "); do echo "$n:$(awk '/^VmRSS/{r=$2} /^VmSwap/{s=$2} END{print r "/" s}' /proc/$p/status)"; done; done | tr '\n' ' ')"
echo "avail $(awk '/^MemAvailable:/{print int($2/1024)}' /proc/meminfo) zram $(cat $Z/mm_stat)"
# (the usual inputs, one after another; Notepad brought to the front with its title bar first: the menu's keys came before)
eval "$LP --region 0,0,2,2 --n 1 --limit 10 $FRONT" >/dev/null
eval "$LP --name key-app --n 30 --limit 5000 $KEY"; eval "$LP --name menu-super --n 12 --limit 5000 $MENU"; eval "$LP --name drag-behind --n 20 --limit 5000 $DRAG"
echo "stalls seconds=$(echo "$(cut -d' ' -f1 /proc/uptime) $U" | awk '{print $1-$2}') full_ms=$((($(psi full) - F) / 1000)) some_ms=$((($(psi some) - S) / 1000)) swapin=$(($(vs pswpin) - I)) swapout=$(($(vs pswpout) - O)) oom=$(($(vs oom_kill) - OOM)) guard=$(($(wc -l < /run/rudolf/memguard.log) - ML))"
echo "refaults screen_anon=$(($(sed -n 's/^workingset_refault_anon //p' $G/screen/memory.stat 2>/dev/null) - ${X:-0})) screen_file=$(($(sed -n 's/^workingset_refault_file //p' $G/screen/memory.stat 2>/dev/null) - ${XF:-0})) desktop_anon=$(($(sed -n 's/^workingset_refault_anon //p' $G/desktop/memory.stat) - D)) desktop_file=$(($(sed -n 's/^workingset_refault_file //p' $G/desktop/memory.stat) - DF))"
i=0; while pgrep -f "^$K game" >/dev/null && [ $i -lt 200 ]; do sleep 1; i=$((i+1)); done; cat /tmp/game.out /tmp/call.out
tail -n +$((ML + 1)) /run/rudolf/memguard.log | tail -4 | sed 's/^/guard: /'; pkill -f "^$K"; sleep 2; echo turn-is-over
'''
# the memory used up: programs of 40 MB, each smaller than the desktop, one after another until the kernel has ended six. Which? GUARD: "before",
# the release's memory guard, or "this", this tree's in its place
FILL = r'''#!/bin/sh
GUARD=$1; K=/tmp/kload; o() { awk '$1=="oom_kill"{print $2}' /proc/vmstat; }; desk() { pgrep -f '^/tmp/rnm/rudolf-native [-]-rudolf-kiosk' | head -1; }
pkill -f "^$K"; G=/usr/bin/rudolf-memguard; [ -e /tmp/guard.release ] || { cp $G /tmp/guard.release; cp /tmp/fx/rudolf-memguard /tmp/guard.this; chmod 755 /tmp/guard.*; }
# (every turn "before" comes before the first "this": the release's own is not put back)
[ $GUARD = this ] && ! cmp -s $G /tmp/guard.this && mount --bind /tmp/guard.this $G
D=$(desk); echo 0 > /proc/$D/oom_score_adj; for p in $(pgrep -f '^rudolf-memguard'); do kill $p; done; sleep 12
cmp -s /proc/$(pgrep -f '^rudolf-memguard' | head -1)/exe /tmp/guard.$([ $GUARD = this ] && echo this || echo release) && R=yes || R=NO; P=$(cat /proc/$D/oom_score_adj)
who() { for p in $(cat /sys/fs/cgroup/desktop/cgroup.procs); do echo "$(cat /proc/$p/comm):$(cat /proc/$p/oom_score_adj):$(awk '/^VmRSS|^VmSwap/{s+=$2} END{print int(s/1024)}' /proc/$p/status)MB"; done | sort | tr '\n' ' '; }
echo "who guard=$GUARD $(who)"; dmesg -c > /dev/null; A=$(o); n=0
while [ $n -lt 200 ] && [ $(($(o) - A)) -lt 6 ] && [ "$(desk)" = "$D" ]; do (setsid sh -c "echo 0 > /proc/self/oom_score_adj; exec $K tabs 40" >/dev/null 2>&1 </dev/null &); n=$((n+1)); sleep 1; done
sleep 3; echo "fill guard=$GUARD guard_right=$R desktop_place=$P programs=$n ended=$(($(o) - A)) desktop=$([ "$(desk)" = "$D" ] && echo kept || echo LOST) which=$(dmesg | sed -n 's/.*Killed process [0-9]* (\([^)]*\)).*/\1/p' | tr '\n' ',')"
dmesg | grep 'Killed process' | cut -c1-230 | sed 's/^/  /'; pkill -f "^$K"; sleep 45; echo "who after $(who)"; echo turn-is-over
'''
# the same load for four minutes and nothing measured: what the desktop does meanwhile is looked at from outside (pictures, real keys)
LOOK = r'''#!/bin/sh
K=/tmp/kload; pkill -f "^$K"; A=$(awk '/^MemAvailable:/{print int($2/1024)}' /proc/meminfo); T=$(( (A + $1 - 1200) / 4 ))
for i in 1 2 3 4; do (setsid sh -c "echo 0 > /proc/self/oom_score_adj; exec $K tabs $T" >/dev/null 2>&1 </dev/null &); sleep 2; done
(setsid sh -c "echo 0 > /proc/self/oom_score_adj; exec $K game 1200 240" >/dev/null 2>&1 </dev/null &); sleep 25; echo turn-is-over
'''
# each process of the desktop's: its state, its processor time (1/100 s), major faults, memory and swap (MB), and where its first threads wait
DOING = r'''for p in $(cat /sys/fs/cgroup/desktop/cgroup.procs) $(pgrep -x Xorg); do echo "P $p $(cat /proc/$p/comm) $(sed 's/.*) //' /proc/$p/stat | awk '{print $1, "cpu", $12+$13, "majflt", $10}') $(awk '/^VmRSS|^VmSwap/{print $1 int($2/1024)}' /proc/$p/status | tr '\n' ' ') $(for t in $(ls /proc/$p/task | head -40); do echo "$(cat /proc/$p/task/$t/comm | tr ' ' '_')=$(sed 's/.*) //' /proc/$p/task/$t/stat | cut -c1)/$(cat /proc/$p/task/$t/wchan)"; done | sort | uniq -c | sort -rn | head -7 | awk '{print $1"x"$2}' | tr '\n' ' ')"; done; grep -h . /proc/pressure/memory /proc/pressure/cpu /proc/pressure/io; for g in desktop; do echo "$g $(cat /sys/fs/cgroup/$g/memory.current) $(grep -E '^(low|high|max|oom) ' /sys/fs/cgroup/$g/memory.events | tr '\n' ' ')"; done; tail -4 /run/rudolf/native-desktop.log | cut -c1-200'''
def esc(a): return a.replace('"', '\\"')   # (inside a double-quoted shell variable, read again by eval)

def detached(sh, cmd, secs, say):
    sh(f'rm -f /tmp/mem.out; (setsid {cmd} > /tmp/mem.out 2>&1 </dev/null &); true', 30, False); end = time.time() + secs; o = ''
    while time.time() < end:
        time.sleep(15)
        try: o = sh('grep -q "is-over$" /tmp/mem.out && cat /tmp/mem.out || echo running', 60, False)
        except OSError: o = ''
        if 'turn-is-over' in o: return o
    say('not over in time:', sh('cat /tmp/mem.out', 60, False)[-1500:]); return ''

def turn(sh, P, way, comp, low, over, say):
    c = {n: a for n, _, a in L.rest(P)}
    v = {'BACKMENU': c['menu-super'], 'BACKKEY': c['key-app'], 'MENU': c['menu-super'], 'KEY': c['key-app'], 'DRAG': c['drag-behind'],
         'FRONT': '--do "click {0} {1}; wait 300; click {0} {2}"'.format(P['note'][0] + 200, P['note'][1] + 15, P['note'][1] + 200)}
    sh('cat > /tmp/turn.env <<"XX"\n' + '\n'.join(f'export {k}="{esc(a)}"' for k, a in v.items()) + '\nXX', 30, False)
    o = detached(sh, f"sh -c '. /tmp/turn.env; exec sh /tmp/fx/turn {way} {comp} {low} {over}'", 1200, say); say(o[-5000:])
    d = {'way': way, 'cases': {}}
    for l in re.findall(r'^\{.*\}$', o, re.M): j = json.loads(l); d['cases'][j['name']] = j
    for k in ('conf', 'stalls', 'refaults'): m = re.search(rf'^{k} (.*)$', o, re.M); d[k] = dict(x.split('=', 1) for x in m.group(1).split()) if m else {}
    m = re.search(r'game frames=(\d+) slow33=(\d+) slow100=(\d+)', o); d['game'] = [int(x) for x in m.groups()] if m else None
    m = re.search(r'call n=(\d+) late10=(\d+)', o); d['call'] = [int(x) for x in m.groups()] if m else None
    m = re.search(r'^swapped (.*)$', o, re.M); d['swapped'] = m.group(1) if m else ''
    return d

HEAD = f"{'way':10} t | {'back: the menu seen, each':^34} {'whole':>6} | {'back: a letter, each':^26} | {'menu p50 p95':^13} | {'letter p50 p95':^14} | {'behind p50 p95':^14} | {'full s':>6} {'some s':>6} | game>33 >100 | late | oom guard"
def line(d):
    c = d['cases']; e = lambda k: ' '.join(f'{x:.0f}' for x in c[k].get('each', [])) if k in c else '-'
    g = lambda k: f"{c[k]['first_ms']['p50']:6.1f} {c[k]['first_ms']['p95']:6.1f}" if k in c and c[k]['n'] else '-'; s = d['stalls']; n = lambda k: int(s.get(k, -1000)) / 1000
    return (f"{d['way']:10} {d.get('turn', 0)} | {e('back-menu'):34} {c['back-menu']['last_ms']['p50'] if 'back-menu' in c else 0:6.0f} | {e('back-key'):26} | {g('menu-super'):13} | {g('key-app'):14} | {g('drag-behind'):14} | "
            f"{n('full_ms'):6.1f} {n('some_ms'):6.1f} | {(d['game'] or [0, -1, -1])[1]:7d} {(d['game'] or [0, -1, -1])[2]:4d} | {(d['call'] or [0, -1])[1]:4d} | {s.get('oom')} {s.get('guard')}")
