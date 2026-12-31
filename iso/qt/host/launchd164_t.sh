#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 11, item 5, step 5): rudolf-launchd, the accounts' programs started outside rudolfd's filters.
#   - rudolf-rootd starts it before rudolfd, and rudolfd (here launchprobe: rudolfd's own client, rudolfd-launchd.inc, built in
#     unchanged, started by rudolf-rootd as rudolfd is) gets its descriptor;
#   - refused: uid 0, a system user, a user of 1000 or more that is not an account's (acctUID), an account whose group is
#     root's, a uid with no user, a relative path, LD_PRELOAD, LD_LIBRARY_PATH and LD_AUDIT, a request from a program that
#     is not the rudolfd rudolf-rootd started; each said in the health log;
#   - a test account's program runs as that user, with its groups (never root's), no capabilities, no no_new_privs, its
#     own session, USER and HOME its own, and Seccomp 0, while "rudolfd" (with its layer 1 "on") has 2;
#   - two such programs can read each other's memory (process_vm_readv, as Proton's wineserver does), and the old way (the
#     account's session started inside the drives helper's filter, as drives-home's au_session_start does) cannot: the
#     reason for the launcher;
#   - the exit status and a signal by pidfd reach rudolfd; ending an account (sign-out) ends its programs and no other's;
#   - without the launcher rudolfd starts the program itself, with its filters, and says so in the health log;
#   - the launcher ends once rudolfd and its programs have.
# Test accounts only (uids 51001-51004, users in this test's own lists: the launcher's test build reads them, not /etc's).
# Stops only what it started. Needs root and gcc.   sh launchd164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; ISO=$HERE/../..; T=$(mktemp -d /tmp/ld164.XXXXXX); chmod 755 $T
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 1200)"; F=$((F+1)); fi; }
trap 'rm -rf $T' EXIT
mkdir -p $T/h1 $T/h2 $T/h3; chmod 755 $T/h1 $T/h2 $T/h3
cat > $T/passwd <<EOF
root:x:0:0:root:/root:/bin/sh
daemon:x:2:2:daemon:/usr/sbin:/usr/sbin/nologin
rudolf:x:1000:1000::/home/rudolf:/bin/sh
acct51001:x:51001:51001::$T/h1:/bin/sh
acct51002:x:51002:51002::$T/h2:/bin/sh
acct51003:x:51003:0::$T/h3:/bin/sh
someone:x:51004:51004::/:/bin/sh
EOF
cat > $T/group <<EOF
root:x:0:acct51001
acct51001:x:51001:
acct51002:x:51002:
acct51003:x:51003:
tg:x:51500:rudolf,acct51001
EOF
printf 'RR_TEST_PASSWD=%s/passwd\nRR_TEST_GROUP=%s/group\nRR_TEST_HEALTH=%s/health.log\n' $T $T $T > $T/conf
. $ISO/systools/hardflags.sh
gcc -O2 -Wall -Werror -DRR_TEST -DRR_TEST_CONF="\"$T/conf\"" -o $T/rudolf-launchd $SYS/rudolf-launchd.c 2> $T/b.err \
	&& gcc -O2 -w -DRR_TEST -o $T/rudolf-rootd $SYS/rudolf-rootd.c 2>> $T/b.err \
	&& gcc -O2 -Wall -Werror -DRR_TEST -I$SYS -o $T/launchprobe $HERE/fixtures/launchprobe.c 2>> $T/b.err \
	&& gcc -O2 -Wall -o $T/launchkid $HERE/fixtures/launchkid.c 2>> $T/b.err \
	&& gcc -O2 $HARD -Wall -Werror -o $T/rel-launchd $SYS/rudolf-launchd.c 2>> $T/b.err
ok "0. rudolf-launchd builds (no warnings), and as the release builds it, hardened" "$([ $? = 0 ] && python3 $ISO/systools/hardcheck.py $T/rel-launchd >/dev/null && echo 1)" "$(cat $T/b.err)"
[ $F = 0 ] || { echo "$N checks, $F failed"; exit 1; }
cp $T/launchprobe $T/otherprobe; chmod 755 $T/*
K=$T/launchkid
# rudolfd's stand-in, through rudolf-rootd; LP_CONFINE=on: rudolfd's layer 1 "on" (Seccomp 2)
rd() { : > $T/health.log; env RR_TEST_LAUNCHD=${LD:-$T/rudolf-launchd} RR_TEST_PASSWD=$T/passwd RR_TEST_GROUP=$T/group LP_CONFINE=on $EXTRA timeout -k 5 60 $T/rudolf-rootd $T/launchprobe "$@" 2>&1; }
leftover() { for p in $(ls /proc | grep '^[0-9]*$'); do { tr '\0' ' ' < /proc/$p/cmdline; } 2>/dev/null | grep -q "^$T/rudolf-launchd " && echo $p; done; }

# ---- 1. started, and handed over
o=$(rd seccomp)
ok "1. rudolf-rootd starts rudolf-launchd and gives rudolfd its descriptor; rudolfd with layer 1 on has Seccomp 2" "$(echo "$o" | grep -qx 'launcher=yes' && echo "$o" | grep -qx 'probe seccomp=2' && echo 1)" "$o"
ok "...and the launcher has ended with rudolfd (it started nothing)" "$([ -z "$(leftover)" ] && echo 1)" "$(leftover)"

# ---- 2. refusals
for c in "0 uid 0" "2 uid 2: a system user" "1000 is not an account's own Linux user" "51003 is not an account's own Linux user" "51004 is not an account's own Linux user" "51999 is no user"; do
	u=${c%% *}; why=${c#* }
	o=$(rd raw $u $K); h=$(cat $T/health.log)
	ok "2. uid $u refused (${why#*: })" "$(echo "$o" | grep -q '^refused:' && ! echo "$o" | grep -q '^started' && echo "$h" | grep -q "rudolf-launchd refused a start: .*$why" && echo 1)" "$o | $h"
done
o=$(rd raw 51001 bin/true); h=$(cat $T/health.log)
ok "2. a relative path refused" "$(echo "$o" | grep -q '^refused:' && echo "$h" | grep -q 'not an absolute path' && echo 1)" "$o | $h"
for v in LD_PRELOAD LD_LIBRARY_PATH LD_AUDIT; do
	o=$(rd raw 51001 $K "$v=/tmp/x.so"); h=$(cat $T/health.log)
	ok "2. an environment with $v refused" "$(echo "$o" | grep -q '^refused:' && echo "$h" | grep -q "sets $v" && echo 1)" "$o | $h"
done
o=$(rd foreign $T/otherprobe 51001 $K); h=$(cat $T/health.log)
ok "2. a request from a program that is not the rudolfd rudolf-rootd started refused (another file with the same code)" "$(echo "$o" | grep -q '^refused:' && ! echo "$o" | grep -q '^started' && echo "$h" | grep -q "rudolf-launchd refused a request: a request from $T/otherprobe" && echo 1)" "$o | $h"

# ---- 3. a test account's program
o=$(rd run 51001 $K status)
ok "3. a test account's program runs as that user (uid and gid 51001), with its groups and never root's (root's group lists it here)" "$(echo "$o" | grep -qx 'uid=51001,51001 gid=51001,51001' && echo "$o" | grep -qx 'Groups=51001 51500 *' && echo 1)" "$o"
ok "...with Seccomp 0 while rudolfd's is 2 (no filter of Rudolf OS's), no capabilities, no no_new_privs (as on any Linux)" "$(echo "$o" | grep -qx 'probe seccomp=2' && echo "$o" | grep -qx 'Seccomp=0' && echo "$o" | grep -qx 'CapEff=0000000000000000' && echo "$o" | grep -qx 'CapPrm=0000000000000000' && echo "$o" | grep -qx 'NoNewPrivs=0' && echo 1)" "$o"
ok "...in a session of its own, USER and HOME the account's, a PATH, in the working folder asked, and its pidfd handed over" "$(echo "$o" | grep -qx 'SID_IS_ME=1' && echo "$o" | grep -qx 'USER=acct51001' && echo "$o" | grep -qx "HOME=$T/h1" && echo "$o" | grep -q '^PATH=/' && echo "$o" | grep -qx 'CWD=/' && echo "$o" | grep -q 'pidfd=yes' && echo "$o" | grep -qx 'status 0' && echo 1)" "$o"
o=$(rd run 51001 $K status -e USER=root -e HOME=/elsewhere)
ok "...USER cannot be set to another's; HOME may be given" "$(echo "$o" | grep -qx 'USER=acct51001' && echo "$o" | grep -qx 'HOME=/elsewhere' && echo 1)" "$o"

# ---- 4. process_vm_readv: through the launcher it works; the old way it cannot
o=$(rd pvm 51001 $K)
ok "4. two programs of a test account started through the launcher read each other's memory (process_vm_readv), rudolfd's layer 1 on" "$(echo "$o" | grep -qx 'read ok' && echo "$o" | grep -qx 'reader status 0' && echo 1)" "$o"
o=$(EXTRA=LP_HELPER=drives rd pvm 51001 $K)
ok "...and the old way (the account's session started inside the drives helper's filter, as drives-home does) cannot: the reason for the launcher" "$(echo "$o" | grep -q '^read refused' && echo "$o" | grep -qx 'reader status 3' && echo 1)" "$o"

# ---- 5. exit status, a signal by pidfd, sign-out
o=$(rd run 51001 $K exit 7)
ok "5. the program's exit status reaches rudolfd (7)" "$(echo "$o" | grep -qx 'status 7' && echo 1)" "$o"
o=$(rd run 51001 $T/missing)
ok "...a program that cannot be started: 253, and why in its stderr" "$(echo "$o" | grep -qx 'status 253' && echo "$o" | grep -q 'rudolf-launchd: .*/missing could not be started (the program: No such file' && echo 1)" "$o"
o=$(rd signal 51001 $K)
ok "...a signal by its pidfd ends it, and its status says so (143)" "$(echo "$o" | grep -qx 'still running: yes' && echo "$o" | grep -qx 'signalled by its pidfd: yes' && echo "$o" | grep -qx 'status 143' && echo 1)" "$o"
o=$(rd signout 51001 51002 $K)
ok "...signing an account out ends its programs (2, each 143) and no other account's" "$(echo "$o" | grep -qx 'ended 2' && echo "$o" | grep -qx 'statuses 143 143' && echo "$o" | grep -qx 'other still running: yes' && echo 1)" "$o"
ok "...and the launcher has ended with rudolfd and its programs" "$([ -z "$(leftover)" ] && echo 1)" "$(leftover)"
o=$(rd caps 51001 $K); BND=$(sed -n 's/^CapBnd:[[:space:]]*//p' /proc/self/status)
ok "5b. (the review of #1366) the launcher, still root, keeps only CAP_SETUID, CAP_SETGID and CAP_KILL, and CAP_SYS_PTRACE permitted for its check of a request's sender; no inheritable or ambient ones; the bounding set left whole (a set-user-ID program the account runs gets what it gets on any Linux)" "$(echo "$o" | grep -qx 'launcher CapEff=00000000000000e0' && echo "$o" | grep -qx 'launcher CapPrm=00000000000800e0' && echo "$o" | grep -qx 'launcher CapInh=0000000000000000' && echo "$o" | grep -qx 'launcher CapAmb=0000000000000000' && echo "$o" | grep -qx "launcher CapBnd=$BND" && echo "$o" | grep -q '^launcher Uid=0 0 0 0' && echo 1)" "$o"

# ---- 6. without the launcher
o=$(LD=$T/nothing-here rd run 51001 $K status)
ok "6. without rudolf-launchd rudolfd starts the program itself, as the account's user, with its filters (Seccomp 2), and says so in the health log" "$(echo "$o" | grep -qx 'launcher=no' && echo "$o" | grep -qx 'uid=51001,51001 gid=51001,51001' && echo "$o" | grep -qx 'Seccomp=2' && echo "$o" | grep -q '^health security: rudolf-launchd is not running' && echo "$o" | grep -qx 'status 0' && echo 1)" "$o"
o=$(LD=$T/nothing-here rd raw 0 $K)
ok "...with the same refusals (uid 0)" "$(echo "$o" | grep -q '^refused: uid 0' && echo 1)" "$o"

# ---- 8. step 2: rudolfd's own command lines through the launcher (rudolfd-launchrun.inc's ld_run and ld_run_out, rudolfd-users.inc's
# au_session_progs), in launchrun: rudolfd.c itself (main renamed), started by rudolf-rootd with layer 1 "on", in a mount namespace of
# its own with /run a fresh tmpfs (the session's file is /run/rudolf/acct-session.env); the session's programs are stand-ins
mkdir -p $T/out; chmod 1777 $T/out
SL=$T/out/s.log
printf '#!/bin/sh\n{ echo "bus $(id -u) $(sed -n "s/^Seccomp:[[:space:]]*//p" /proc/self/status) $(cat /proc/$PPID/comm) $*"; echo "busenv XDG_RUNTIME_DIR=$XDG_RUNTIME_DIR HOME=$HOME USER=$USER"; } >> %s\nexit 0\n' $SL > $T/fbus
printf '#!/bin/sh\necho "$1 $(id -u) $(sed -n "s/^Seccomp:[[:space:]]*//p" /proc/self/status) $(cat /proc/$PPID/comm) $2 ${DBUS_SESSION_BUS_ADDRESS:+bus}" >> %s\nexec sleep 300\n' $SL > $T/fsess
printf '#!/bin/sh\nexec %s/fsess keyring "$@"\n' $T > $T/fkr; printf '#!/bin/sh\nexec %s/fsess portal "$@"\n' $T > $T/fportal
chmod 755 $T/fbus $T/fsess $T/fkr $T/fportal
gcc -O1 -w -DRR_TEST -I$SYS -DAU_DBUS="\"$T/fbus\"" -DAU_KEYRING="\"$T/fkr\"" -DAU_KEYRING_DAEMON="\"$T/fkr\"" -DAU_PORTAL_PROG="\"$T/fportal\"" -DRPK_BIN="\"$T/frpk\"" -o $T/launchrun $HERE/fixtures/launchrun.c -lz 2> $T/b2.err
ok "8. rudolfd built with its command lines through the launcher (launchrun: rudolfd.c, main renamed)" "$([ $? = 0 ] && echo 1)" "$(cat $T/b2.err)"
printf 'uTestAa01 51001 moved\n' > $T/map; mkdir -p $T/homes $T/ru/51001
printf 'DISPLAY=:0\nHOME=%s/homes/acct51001\nUSER=acct51001\nLOGNAME=acct51001\nXDG_RUNTIME_DIR=%s/ru/51001\nXDG_CURRENT_DESKTOP=Rudolf:GNOME\nPULSE_SERVER=unix:/run/rudolf/pulse/native\n' $T $T > $T/senv
printf '#!/bin/sh\nmount -t tmpfs none /run && mkdir -p /run/rudolf || exit 1\n[ "$SENV" ] && cp "$SENV" /run/rudolf/acct-session.env\n[ "$PWB" ] && { mount --bind %s/passwd /etc/passwd && mount --bind %s/group /etc/group || exit 1; }\nexec "$@"\n' $T $T > $T/inns; chmod 755 $T/inns
rs() { : > $T/health.log; : > $SL; chmod 666 $SL; env RR_TEST_LAUNCHD=${LD:-$T/rudolf-launchd} RR_TEST_PASSWD=$T/passwd RR_TEST_GROUP=$T/group LP_CONFINE=on SENV=$SENV PWB=$PWB timeout -k 5 60 unshare -m $T/inns $T/rudolf-rootd $T/launchrun "$@" 2>&1; }
printf 'HOME=/hh\nXFOO=a b'"'"'c$x `id`\nLD_PRELOAD=/x.so\nbad line\nUSER=root\n' > $T/envf; chmod 644 $T/envf; : > $T/out/run.log; chmod 666 $T/out/run.log
o=$(rs run 51001 $T/envf $T/out/run.log 5000 $K env HOME XFOO LD_PRELOAD USER PATH RUDOLF_LAUNCHD_FD); l=$(cat $T/out/run.log)
ok "8a. ld_run (su ACCOUNT -c 'set -a; . FILE; set +a; exec ...' >>LOG without a shell): the program's exit status, its output appended to the log; the file's values as written (never expanded), its HOME; USER the account's; the loader's LD_* and rudolfd's descriptors not handed on; rudolfd's PATH" "$(echo "$o" | grep -qx 'rudolfd seccomp=2' && echo "$o" | grep -qx 'status 0' && echo "$l" | grep -qx 'HOME=/hh' && echo "$l" | grep -qxF 'XFOO=a b'"'"'c$x `id`' && echo "$l" | grep -qx 'LD_PRELOAD=-' && echo "$l" | grep -qx 'USER=acct51001' && echo "$l" | grep -qx 'RUDOLF_LAUNCHD_FD=-' && echo "$l" | grep -q '^PATH=/' && echo 1)" "$o | $l"
o=$(rs run 51001 - - 5000 $K exit 7); o2=$(rs run 51001 - - 600 $K hold); o3=$(rs run 0 - - 5000 $K exit 0)
ok "...an exit status as the shell's (7); past its time ended, TERM then KILL, as timeout did (124); uid 0 not started (-1)" "$(echo "$o" | grep -qx 'status 7' && echo "$o2" | grep -qx 'status 124' && echo "$o3" | grep -qx 'status -1' && echo 1)" "$o | $o2 | $o3"
o=$(rs out 51001 - 0 5000 $K say OUT ERR); o2=$(rs out 51001 - 1 5000 $K say OUT ERR)
ok "8b. ld_run_out (popen of su's command line): its output read back, its errors only when asked (2>&1)" "$(echo "$o" | grep -qx 'out\[OUT' && ! echo "$o" | grep -q ERR && echo "$o2" | grep -qx 'out\[OUT' && echo "$o2" | grep -qx 'ERR' && echo "$o2" | grep -qx 'status 0' && echo 1)" "$o | $o2"
o=$(SENV=$T/senv rs session uTestAa01 $T/map $T/homes $T/ru); s8=$(cat $SL)
ok "8c. the account's session's D-Bus started through the launcher with the session's file (its XDG_RUNTIME_DIR, HOME, USER), as the account's user, Seccomp 0 while rudolfd's is 2; its address added to the file once (not started twice)" "$(echo "$o" | grep -qx 'rudolfd seccomp=2' && echo "$s8" | grep -qx "bus 51001 0 rudolf-launchd --session --fork --nopidfile --address=unix:path=$T/ru/51001/bus" && [ "$(grep -c '^bus ' $SL)" = 1 ] && echo "$s8" | grep -qx "busenv XDG_RUNTIME_DIR=$T/ru/51001 HOME=$T/homes/acct51001 USER=acct51001" && [ "$(echo "$o" | grep -c "DBUS_SESSION_BUS_ADDRESS=unix:path=$T/ru/51001/bus")" = 1 ] && echo 1)" "$o | $s8"
ok "...its portal and keyring too, with the bus (Seccomp 0, the launcher's children); at sign-out the launcher ends them (2)" "$(echo "$s8" | grep -qx 'portal 51001 0 rudolf-launchd  bus' && echo "$s8" | grep -qx 'keyring 51001 0 rudolf-launchd start bus' && echo "$o" | grep -qx 'ended 2' && [ -z "$(leftover)" ] && echo 1)" "$o | $s8 | $(leftover)"
o=$(SENV=$T/senv LD=$T/nothing-here rs session uTestAa01 $T/map $T/homes $T/ru); s8=$(cat $SL); pkill -u 51001 -f "^sleep 300" 2>/dev/null
ok "...without the launcher rudolfd starts them itself, as before (with its filters: Seccomp 2)" "$(echo "$s8" | grep -qx "bus 51001 2 launchrun --session --fork --nopidfile --address=unix:path=$T/ru/51001/bus" && echo "$s8" | grep -qx 'keyring 51001 2 launchrun start bus' && echo 1)" "$o | $s8"
printf 'DISPLAY=:0\nHOME=/elsewhere\n' > $T/senv2; o=$(SENV=$T/senv2 rs session uTestAa01 $T/map $T/homes $T/ru)
ok "...nothing for an account that is not the one signed in (the session's file is another's)" "$([ ! -s $SL ] && ! echo "$o" | grep -q DBUS && echo 1)" "$o | $(cat $SL)"
o=$(grep -c 'su -s /bin/sh' $SYS/rudolfd-users.inc $SYS/rudolf-accounts.c | sed 's/.*://' | tr '\n' ' ')
ok "8d. rudolfd-users.inc's and the accounts helper's su command lines are all gone (step 2's first part)" "$([ "$o" = '0 0 ' ] && echo 1)" "$o"
o=$(sed -n '/^static int au_session_start/,/^}/p' $SYS/rudolfd-users.inc)
ok "...and drives-home (the drives helper's filter) starts none of the session's programs: rudolfd does, through the launcher, once the unlock has answered" "$(echo "$o" | grep -q 'if (!root_home_here) au_session_progs(id);' && ! echo "$o" | grep -q 'AU_DBUS\|{ AU_KEYRING\|AU_PORTAL_PROG' && grep -q 'if (!st) au_session_progs(acct);' $SYS/rudolfd-roothome.inc && grep -q 'if (!st) { au_session_progs(acct); return 0; }' $SYS/rudolfd-roothome.inc && echo 1)" ""
o=$(for f in $SYS/rudolfd.c $SYS/rudolfd-*.inc; do grep -n 'setuid(\|setresuid(' $f | grep -v 'getuid\|!setresuid(0\|!setuid(0' | while IFS=: read n rest; do sed -n "$((n-12)),$((n))p" $f | grep -q 'ld_privfds_close();' || echo "$(basename $f):$n"; done; done)
ok "8e. (the review of #1366) every child of rudolfd's that becomes another user closes its descriptors to the launcher and to rudolf-rootd first" "$([ -z "$o" ] && echo 1)" "$o"

# ---- 9. step 2's second part: rudolfd.c's places (apps/run, native/run, games/info and games/import, pkg/run, pkg/exec), in launchrun
# with /etc/passwd and /etc/group the test's own (in its mount namespace only: PWB) so that rudolfd's getpwnam knows the test accounts
printf '#!/bin/sh\necho "rpk $(id -u) $(id -G) seccomp=$(sed -n "s/^Seccomp:[[:space:]]*//p" /proc/self/status) parent=$(cat /proc/$PPID/comm) cwd=$(pwd) HOME=$HOME USER=$USER LANG=$LANG XDG=$XDG_RUNTIME_DIR args=$*"\necho "err line" >&2\n[ "$2" = hold ] && exec sleep 300\nexit 3\n' > $T/frpk
printf '#!/bin/sh\necho "kid $(id -u) $(sed -n "s/^Seccomp:[[:space:]]*//p" /proc/self/status) $(cat /proc/$PPID/comm) XTRA=$XTRA GAMES_TMP=$GAMES_TMP HOME=$HOME XFOO=$XFOO umask=$(umask) args=$*"\n[ "$1" = fork ] && { sleep 300 & echo "child $!"; wait; }\n[ "$1" = slow ] && sleep 1\nexit 5\n' > $T/fprog
chmod 755 $T/frpk $T/fprog
export PWB=1
o=$(rs acct acct51001; rs acct rudolf; rs acct acct51003; rs acct acct99999)
ok "9. ld_acct_uid: an account's own Linux user (acct51001) goes through the launcher, and acct51003 is sent there too (its group root's: the launcher's own list refuses it); the desktop's user (rudolf) and a name with no user do not (0: started as before)" "$(echo "$o" | grep -qx 'acct 51001' && echo "$o" | grep -qx 'acct 51003' && [ "$(echo "$o" | grep -c '^acct 0$')" = 2 ] && echo 1)" "$o"
: > $T/out/sp.log; chmod 666 $T/out/sp.log
o=$(rs spawn 51001 $T/envf $T/out/sp.log $T/fprog slow a b); timeout 2 tail -f /dev/null; l=$(cat $T/out/sp.log)
ok "9a. ld_spawn (setsid su ACCOUNT -c 'set -a; . FILE; set +a; X=..; exec ...' >>LOG &): a pid at once, the program run on as the account's user with Seccomp 0 while rudolfd's is 2, the launcher its parent, the file's values and the extra entry, umask 022, its output in the log" "$(echo "$o" | grep -qx 'rudolfd seccomp=2' && echo "$o" | grep -q '^pid [1-9]' && echo "$l" | grep -qxF 'kid 51001 0 rudolf-launchd XTRA=1 GAMES_TMP= HOME=/hh XFOO=a b'"'"'c$x `id` umask=0022 args=slow a b' && echo 1)" "$o | $l"
o=$(rs spawn 1000 - - $T/fprog); o2=$(rs spawn 51001 - - fprog)
ok "...the desktop's user (1000) and a relative path not started (-1)" "$(echo "$o" | grep -qx 'pid -1' && echo "$o2" | grep -qx 'pid -1' && echo 1)" "$o | $o2"
o=$(rs group 51001 $T/fprog fork); left=$(ps -u 51001 -o pid=,args= | grep 'sleep 300' | grep -v grep)
ok "9b. ld_kill_group: the program leads a process group of its own (the launcher's setsid), and its group is signalled (a child it started ends too, as native/stop's kill(-pid) did): its exit status by the launcher (143); once waited for and its pidfd closed, nothing is signalled" "$(echo "$o" | grep -qx 'pgid 1' && echo "$o" | grep -qx 'status 143' && echo "$o" | grep -qx 'after -1' && [ -z "$left" ] && echo 1)" "$o | $left"
o=$(rs job 51001 $T/fprog x y)
ok "9c. start_job_as (start_job's su ACCOUNT -c '...' for the games' import): job.name at once and running until it ends, its output in job.log, its exit status in job.status (5) from the launcher (rudolfd is not its parent), Seccomp 0, GAMES_TMP given, no shell" "$(echo "$o" | grep -qx 'running 1' && echo "$o" | grep -qx 'name test-job' && echo "$o" | grep -qx 'job.status 5' && echo "$o" | grep -qF 'job.log[kid 51001 0 rudolf-launchd XTRA= GAMES_TMP=/g' && echo "$o" | tail -1 | grep -qx 'running 0' && echo 1)" "$o"
o=$(rs job 0 $T/fprog x)
ok "...a job for uid 0 is not started: job.status 253 and why in its log" "$(echo "$o" | grep -qx 'job.status 253' && echo "$o" | grep -q 'It could not be started' && echo 1)" "$o"
o=$(SENV=$T/senv rs pkg uTestAa01 $T/map $T/homes $T/ru exec 'name=tool&args=one%1Ftwo'); b=$(echo "$o" | sed -n 's/^reply //p'); out=$(echo "$b" | python3 -c 'import sys,json,base64; j=json.load(sys.stdin); print(base64.b64decode(j["out64"]).decode().strip()); print("code", j["code"]); print("err", j["err"].strip())' 2>&1)
ok "9d. pkg/exec (rudolfd's own api_pkg_exec) for the signed-in account: through the launcher, as its user with its groups, Seccomp 0 while rudolfd's is 2, its home its folder, HOME, USER and LANG as before, its output and errors back, its exit status (3) from the launcher" "$(echo "$o" | grep -qx 'rudolfd seccomp=2' && echo "$out" | grep -qx "rpk 51001 51001 51500 seccomp=0 parent=rudolf-launchd cwd=$T/h1 HOME=$T/h1 USER=acct51001 LANG=C.UTF-8 XDG= args=run tool one two" && echo "$out" | grep -qx 'code 3' && echo "$out" | grep -qx 'err err line' && echo 1)" "$o | $out"
o=$(SENV=$T/senv rs pkg uTestAa01 $T/map $T/homes $T/ru run 'name=hold')
ok "9e. pkg/run for the signed-in account: started through the launcher with the session's file (its XDG_RUNTIME_DIR), its pid in native.pid as \$! was, leading its own process group (native/stop's kill(-pid) ends it), as its user with Seccomp 0" "$(echo "$o" | grep -q '^reply {"ok":true' && echo "$o" | grep -qx 'native uid=51001 seccomp=0 leader=1' && echo "$o" | grep -qF "rpk 51001 51001 51500 seccomp=0 parent=rudolf-launchd cwd=/ HOME=$T/homes/acct51001 USER=acct51001" && echo "$o" | grep -qF "XDG=$T/ru/51001 args=run hold" && [ -z "$(ps -u 51001 -o args= | grep 'sleep 300')" ] && echo 1)" "$o"
o=$(rs pkg uTestAa01 $T/map $T/homes $T/ru exec 'name=tool')
ok "...with nobody's session file (the desktop's own user, nobody signed in): as before, rudolfd's own child (its filters: Seccomp 2), never the launcher" "$(echo "$o" | sed -n 's/^reply //p' | python3 -c 'import sys,json,base64; print(base64.b64decode(json.load(sys.stdin)["out64"]).decode())' | grep -q '^rpk 1000 .*seccomp=2 parent=launchrun' && echo 1)" "$o"
unset PWB
o=$(grep -c 'su -s /bin/sh' $SYS/rudolfd.c); a=$(sed -n '/^static void api_apps/,/^}/p;/^static void api_native(/,/^}/p;/^static void api_games/,/^}/p;/^static void api_pkg(/,/^}/p' $SYS/rudolfd.c)
ok "9f. rudolfd.c's places for an account go through the launcher (apps/run, native/run with the emulator's set-up, games/info, games/import, pkg/run; pkg/exec above), each falling back to its old line only for a user that is not an account's; the desktop's own three (the clipboard, the sign-in window, Print to PDF: uid 1000, which the launcher refuses) stay" "$([ "$o" = 8 ] && [ "$(echo "$a" | grep -c 'ld_acct_uid(')" = 5 ] && echo "$a" | grep -q 'ld_spawn(lu, "app", av, ae, NULL, lg)' && echo "$a" | grep -q 'ld_spawn(lu, "native", av, ae, NULL, RUN "/native.log")' && echo "$a" | grep -q 'ld_run(lu, "emu-setup", sv, ae, RUN "/native.log", 20000, 1)' && echo "$a" | grep -q 'start_job_as("games-import", lu, AV, EX)' && echo "$a" | grep -q 'ld_spawn(lu, "rpk-run", av, ae, NULL, RUN "/native.log")' && echo "$a" | grep -q '"games-dirs", MK' && [ "$(grep -c "su -s /bin/sh rudolf -c" $SYS/rudolfd.c)" = 3 ] && echo 1)" "$o"

# ---- 7. where it is wired
o=$(grep -A8 '^	root_init();' $SYS/rudolfd.c | grep -E '^	(root_init|ld_init|confine_boot|ld_say)\(')   # (the four in their order; 1.6.5 put keys_start() between, after the confinement)
ok "7. rudolfd takes the launcher's descriptor at its start, before it confines itself (ld_init between root_init and confine_boot), and says when there is none (ld_say)" "$(echo "$o" | sed -n 2p | grep -q '^	ld_init();' && echo "$o" | sed -n 3p | grep -q '^	confine_boot();' && echo "$o" | sed -n 4p | grep -q '^	ld_say(cf_mode != CF_OFF);' && echo 1)" "$o"
ok "...and the release builds it and installs it as root's 0700, hardened (mkrootfs.sh, ci_release.sh)" "$(grep -q 'gcc -O2 $HARD -o usr/lib/rudolf/rudolf-launchd "$SYS/rudolf-launchd.c" && chmod 700 usr/lib/rudolf/rudolf-launchd' $ISO/mkrootfs.sh && grep -q 'gcc -O2 $HARD -o "$B/rudolf-launchd" sys/rudolf-launchd.c' $ISO/systools/ci_release.sh && grep -q 'install -o root -g root -m 0700 "$B/rudolf-launchd" "$W/broot/usr/lib/rudolf/rudolf-launchd"' $ISO/systools/ci_release.sh && grep -q 'hardcheck.py "$B/rudolf-launchd"' $ISO/systools/ci_release.sh && grep -q '#define RL_PATH     "/usr/lib/rudolf/rudolf-launchd"' $SYS/rudolf-launchd.h && echo 1)" ""
ok "...and rudolf-init is unchanged: it starts rudolfd through rudolf-rootd, which starts the launcher" "$(grep -q 'then rudolf-rootd /usr/bin/rudolfd > $RDLOG 2>&1 &' $SYS/root/sbin/rudolf-init && echo 1)" ""

echo "$N checks, $F failed"
[ $F = 0 ]
