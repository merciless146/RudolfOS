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

# ---- 6. without the launcher
o=$(LD=$T/nothing-here rd run 51001 $K status)
ok "6. without rudolf-launchd rudolfd starts the program itself, as the account's user, with its filters (Seccomp 2), and says so in the health log" "$(echo "$o" | grep -qx 'launcher=no' && echo "$o" | grep -qx 'uid=51001,51001 gid=51001,51001' && echo "$o" | grep -qx 'Seccomp=2' && echo "$o" | grep -q '^health security: rudolf-launchd is not running' && echo "$o" | grep -qx 'status 0' && echo 1)" "$o"
o=$(LD=$T/nothing-here rd raw 0 $K)
ok "...with the same refusals (uid 0)" "$(echo "$o" | grep -q '^refused: uid 0' && echo 1)" "$o"

# ---- 7. where it is wired
o=$(grep -A3 '^	root_init();' $SYS/rudolfd.c)
ok "7. rudolfd takes the launcher's descriptor at its start, before it confines itself (ld_init between root_init and confine_boot), and says when there is none (ld_say)" "$(echo "$o" | sed -n 2p | grep -q '^	ld_init();' && echo "$o" | sed -n 3p | grep -q '^	confine_boot();' && echo "$o" | sed -n 4p | grep -q '^	ld_say(cf_mode != CF_OFF);' && echo 1)" "$o"
ok "...and the release builds it and installs it as root's 0700, hardened (mkrootfs.sh, ci_release.sh)" "$(grep -q 'gcc -O2 $HARD -o usr/lib/rudolf/rudolf-launchd "$SYS/rudolf-launchd.c" && chmod 700 usr/lib/rudolf/rudolf-launchd' $ISO/mkrootfs.sh && grep -q 'gcc -O2 $HARD -o "$B/rudolf-launchd" sys/rudolf-launchd.c' $ISO/systools/ci_release.sh && grep -q 'install -o root -g root -m 0700 "$B/rudolf-launchd" "$W/broot/usr/lib/rudolf/rudolf-launchd"' $ISO/systools/ci_release.sh && grep -q 'hardcheck.py "$B/rudolf-launchd"' $ISO/systools/ci_release.sh && grep -q '#define RL_PATH     "/usr/lib/rudolf/rudolf-launchd"' $SYS/rudolf-launchd.h && echo 1)" ""
ok "...and rudolf-init is unchanged: it starts rudolfd through rudolf-rootd, which starts the launcher" "$(grep -q 'then rudolf-rootd /usr/bin/rudolfd > $RDLOG 2>&1 &' $SYS/root/sbin/rudolf-init && echo 1)" ""

echo "$N checks, $F failed"
[ $F = 0 ]
