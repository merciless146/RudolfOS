#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 10, item 1): packages' services inside Debian (rudolf-svc.c, given to Debian by rudolf-debian).
# Real Debian 13 in rudolf-debian (Debian's minimal image as mkdebian.sh takes it, mkdebian.sh's own settings), an account signed in
# (acct1001): services of every kind it runs, its refusals, what starts with Debian and for whom, and what a service can reach.
# With a network, also Debian's own packages: redis-server (Type=notify), nginx (Type=forking) and cron, installed with apt.
#   sudo sh debsvc165_t.sh      (root; gcc, git, python3, unshare, chroot, tar; DEBIAN_ARTIFACTS: a copy of the image's repository;
#                               NOAPT=1: without the packages, said as not tried)
set -u
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; SYS=$ISO/sys
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in gcc git python3 unshare chroot tar gzip; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
T=$(mktemp -d /tmp/debsvc165.XXXXXX); chmod 755 "$T"; trap 'rm -rf "$T"' EXIT
. "$ISO/systools/hardflags.sh"
gcc -O2 -w $HARD_STATIC -o "$T/svc" "$SYS/rudolf-svc.c" 2>"$T/cc.txt" || { cat "$T/cc.txt"; echo "FAIL build rudolf-svc"; exit 1; }
gcc -O2 -w "-DSVC_BIN=\"$T/svc\"" -DSVC_WAIT=2000 -o "$T/rudolf-debian" "$SYS/rudolf-debian.c" -lcrypto -ldl 2>"$T/cc.txt" || { cat "$T/cc.txt"; echo "FAIL build rudolf-debian"; exit 1; }
python3 -I - "$ISO/systools/mkdebian.sh" "$T/settings.sh" <<'P' || { echo "FAIL extract mkdebian settings"; exit 1; }
import sys
s = open(sys.argv[1]).read(); a = s.index('# ---- Rudolf OS settings'); b = s.index('mkdir -p "$OUT"')
open(sys.argv[2], 'w').write('set -e\nVER=13\n' + s[a:b])
P
mkdir -p "$T/iso/sys/root/usr/lib/rudolf"; cp "$SYS/root/usr/lib/rudolf/debian-sudo" "$SYS/root/usr/lib/rudolf/debian-cnf" "$T/iso/sys/root/usr/lib/rudolf/"
SRC=${DEBIAN_ARTIFACTS:-$T/art}
if [ ! -f "$SRC/trixie/oci/blobs/rootfs.tar.gz" ]; then
	git clone -q --depth 1 --branch dist-amd64 --filter=blob:none --sparse https://github.com/debuerreotype/docker-debian-artifacts "$SRC" </dev/null 2>/dev/null && git -C "$SRC" sparse-checkout set trixie </dev/null 2>/dev/null || { echo "SKIP: Debian's image could not be fetched"; echo "0/0 passed"; exit 0; }
fi
cp -L /etc/resolv.conf "$T/resolv.conf" 2>/dev/null   # (before /run is the test's own: on many computers this file is a link into it)
unshare -m --propagation private sh -s "$T" "$SRC" "${NOAPT:-}" <<'EOF'
T=$1; SRC=$2; NOAPT=$3; N=0; F=0; R="$T/rudolf-debian"; D=/persist/debian
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(printf '%s' "${3:-}" | head -c 900)"; F=$((F+1)); fi; }
nap() { timeout "$1" tail -f /dev/null; }
has() { printf '%s\n' "$1" | grep -q -- "$2"; }
trap '"$R" stop >/dev/null 2>&1' EXIT
mkdir -p /persist /home /run; for m in /persist /home /run; do mount -t tmpfs -o mode=0755 t $m || { echo "FAIL tmpfs $m"; exit 1; }; done
mkdir -p /run/rudolf/pulse /run/rudolf $D && tar -C $D --numeric-owner -xzf "$SRC/trixie/oci/blobs/rootfs.tar.gz" || { echo "FAIL the Debian image"; exit 1; }
R=$D HERE=$T/iso bash "$T/settings.sh" > "$T/settings.log" 2>&1 || { echo "FAIL mkdebian.sh's settings"; tail -20 "$T/settings.log"; exit 1; }
R="$T/rudolf-debian"; APT=; cp "$T/resolv.conf" $D/etc/resolv.conf 2>/dev/null
if [ -z "$NOAPT" ]; then
	mkdir -p $D/dev/pts $D/proc; mount --bind /proc $D/proc; mount --bind /dev $D/dev
	chroot $D /usr/bin/env -i PATH=/usr/sbin:/usr/bin:/sbin:/bin DEBIAN_FRONTEND=noninteractive HOME=/root TERM=dumb sh -c 'apt-get -q update && apt-get -q install -y --no-install-recommends redis-server nginx-light cron && apt-get clean' > "$T/apt.log" 2>&1 </dev/null && APT=1
	umount -l $D/dev $D/proc; [ -n "$APT" ] || { echo "FAIL Debian's packages could not be installed (NOAPT=1 leaves them out)"; tail -20 "$T/apt.log"; exit 1; }
fi
echo 13 > $D/etc/rudolf-debian; touch $D/.rudolf-ready
# the test's own services: a user of theirs, and units
echo 'svct:x:998:998::/var/lib/svct:/usr/sbin/nologin' >> $D/etc/passwd; echo 'svct:x:998:' >> $D/etc/group; echo 'extra:x:997:svct' >> $D/etc/group
U=$D/usr/lib/systemd/system; E=$D/etc/systemd/system; mkdir -p $U $E/multi-user.target.wants $D/opt/t $D/usr/lib/systemd/user
unit() { printf '%s\n' "$2" > "$U/$1"; }
cat > $D/opt/t/loop <<'S'
#!/bin/sh
echo "up uid=$(id -u) gid=$(id -g) groups=$(id -G | tr ' ' ,) pwd=$PWD a=$A b=$B home=$HOME args=$*"
trap 'echo "got TERM"; echo bye > /var/tmp/bye-$1; exit 0' TERM
while :; do sleep 0.2; done
S
cat > $D/opt/t/fork <<'S'
#!/bin/sh
# goes to the background twice, in a session of its own, and leaves a second program beside it
setsid sh -c 'echo $$ > /run/fork.pid; trap "" HUP; while :; do sleep 0.3; done' >/dev/null 2>&1 &
setsid sh -c 'trap "" TERM; while :; do sleep 0.31; done' >/dev/null 2>&1 &
sleep 0.2; exit 0
S
cat > $D/opt/t/ready <<'S'
#!/usr/bin/perl
use Socket; $| = 1; select(undef, undef, undef, 1); socket(my $s, AF_UNIX, SOCK_DGRAM, 0);
print "telling $ENV{NOTIFY_SOCKET}\n"; send($s, "READY=1\n", 0, sockaddr_un($ENV{NOTIFY_SOCKET})) unless $ARGV[0]; $SIG{HUP} = sub { print "got HUP\n" }; sleep 1 while 1;
S
cat > $D/opt/t/reach <<'S'
#!/usr/bin/perl
# what a program of Debian's root can reach of Rudolf OS: the same words from a service and from the Terminal's sudo
use Socket; my @r;
push @r, "raw=" . (socket(my $a, AF_INET, SOCK_RAW, 1) ? 1 : 0); socket(my $b, AF_INET, SOCK_STREAM, 0); push @r, "port80=" . (bind($b, sockaddr_in(80, INADDR_LOOPBACK)) ? 1 : 0);
push @r, "persist=" . (-e "/persist" || -e "/.oldroot/persist" ? 1 : 0), "rudolfd=" . (-e "/run/rudolf" ? 1 : 0), "sysrq=" . (open(my $c, '>', '/proc/sysrq-trigger') ? 1 : 0), "sysctl=" . (open(my $d, '>', '/proc/sys/kernel/panic') ? 1 : 0);
push @r, "mknod=" . (system("mknod /tmp/sda b 8 0 2>/dev/null && head -c1 /tmp/sda >/dev/null 2>&1") ? 0 : 1); unlink "/tmp/sda"; push @r, "date=" . (system("date -s @0 >/dev/null 2>&1") ? 0 : 1);
open(my $m, '<', '/proc/self/uid_map'); my $l = <$m>; push @r, "map=" . join(',', split ' ', $l); print join(' ', @r), "\n";
S
chmod 755 $D/opt/t/*
unit t-simple.service '[Unit]
Description=A simple one
[Service]
User=svct
SupplementaryGroups=100
Environment=A=1 "B=two words"
StateDirectory=svct
RuntimeDirectory=svct/in
WorkingDirectory=/var/lib/svct
ExecStart=/opt/t/loop simple ${B} $B %n
Restart=on-failure
RestartSec=200ms
[Install]
WantedBy=multi-user.target'
unit t-root.service '[Service]
ExecStart=/opt/t/loop root
[Install]
WantedBy=multi-user.target'
unit t-fork.service '[Service]
Type=forking
PIDFile=/run/fork.pid
ExecStart=/opt/t/fork
TimeoutStopSec=2'
unit t-ready.service '[Service]
Type=notify
ExecStart=/opt/t/ready
ExecReload=/bin/sh -c "kill -HUP $$MAINPID"'
unit t-never.service '[Service]
Type=notify
TimeoutStartSec=2
ExecStart=/opt/t/ready no'
unit t-once.service '[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/bin/sh -c "echo one"
ExecStart=/bin/sh -c "echo two"
ExecStop=/bin/sh -c "echo undone"'
unit t-bad.service '[Service]
ExecStart=/bin/false
Type=oneshot'
unit t-crash.service '[Service]
ExecStart=/bin/sh -c "exit 7"
Restart=always
RestartSec=100ms'
unit t-net.service '[Service]
ExecStart=/opt/t/loop net
AmbientCapabilities=CAP_NET_ADMIN'
unit t-dev.service '[Service]
ExecStart=/opt/t/loop dev
DeviceAllow=/dev/kvm rw'
unit t-sock.service '[Unit]
Requires=t-sock.socket
[Service]
ExecStart=/opt/t/loop sock'
unit t-own.service '[Service]
ExecStart=/usr/lib/systemd/systemd-networkd'
unit t-walls.service '[Service]
Type=oneshot
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateNetwork=yes
NoNewPrivileges=yes
StateDirectory=walls
ReadWritePaths=/opt
InaccessiblePaths=/opt/secret
MemoryMax=1G
ExecStart=/bin/sh -c "for p in /usr/x /etc/x /var/lib/x /x /opt/x /var/lib/walls/x /tmp/x; do touch $$p 2>/dev/null && echo W $$p || echo R $$p; done; ls /home/rudolf >/dev/null 2>&1 && echo HOME; cat /opt/secret/key 2>/dev/null; echo tmp=$$(ls /tmp | tr -d \\\\n); grep NoNewPrivs /proc/self/status; echo nets=$$(ls /proc/self/net/dev >/dev/null && grep -c : /proc/net/dev)"'
unit t-reach.service '[Service]
Type=oneshot
ExecStart=/opt/t/reach'
unit t-tick.service '[Service]
Type=oneshot
ExecStart=/bin/sh -c "echo tick >> /var/tmp/ticks"'
unit t-tick.timer '[Timer]
OnActiveSec=1
OnUnitActiveSec=1
[Install]
WantedBy=timers.target'
unit t-cal.timer '[Timer]
OnCalendar=*-*-* *:*:*
Unit=t-tick.service'
unit t-dep.service '[Unit]
Requires=t-bad.service
After=t-bad.service
[Service]
ExecStart=/opt/t/loop dep'
unit 't-inst@.service' '[Service]
ExecStart=/opt/t/loop inst %i %p'
unit t-slow.service '[Service]
TimeoutStopSec=5
ExecStart=/bin/sh -c "trap : TERM; while :; do sleep 0.33; done"'
unit t-noisy.service '[Service]
Type=oneshot
ExecStart=/usr/bin/perl -e "print qq(\\x1b]0;owned\\x07\\n); print qq(0123456789012345678901234567890123456789012345678901234567890123456789\\n) for 1..40000"'
ln -s /dev/null $E/t-masked.service; ln -s /usr/lib/systemd/system/t-root.service $E/t-other.service
ln -s /usr/lib/systemd/system/t-root.service $E/multi-user.target.wants/t-root.service   # (as a package's installation enables its own)
printf '[Service]\nExecStart=/opt/t/loop mine %%h\n[Install]\nWantedBy=default.target\n' > $D/usr/lib/systemd/user/t-mine.service
mkdir -p $D/opt/secret; echo KEY > $D/opt/secret/key
( cd $D && find . -xdev \( -perm -4000 -o -perm -2000 \) -printf '%m %p\n' ) > "$T/modes"; python3 - $D <<'P'
import os, sys   # (Debian's own numbers, shifted as rudolf-debian unpacks them)
for r, ds, fs in os.walk(sys.argv[1]):
    for p in [r] + [os.path.join(r, x) for x in fs] + [os.path.join(r, x) for x in ds if os.path.islink(os.path.join(r, x))]:
        s = os.lstat(p); os.chown(p, s.st_uid + 200000 if s.st_uid < 200000 else s.st_uid, s.st_gid + 200000 if s.st_gid < 200000 else s.st_gid, follow_symlinks=False)
P
while read -r m p; do chmod "$m" "$D/$p"; done < "$T/modes"
# two accounts, each with its own user and folder; the first signed in
for u in 1001 1002; do mkdir -p /home/acct$u /run/user/$u; chown $u:$u /home/acct$u /run/user/$u; chmod 700 /home/acct$u /run/user/$u; done; mkdir -p /persist/home/rudolf /home/rudolf; chown 1000:1000 /persist/home/rudolf /home/rudolf
as() { if [ "$1" = 0 ]; then rm -f /run/rudolf/acct-session.env; else printf 'DISPLAY=:0\nHOME=/home/acct%s\nUSER=acct%s\nLOGNAME=acct%s\nXDG_RUNTIME_DIR=/run/user/%s\n' $1 $1 $1 $1 > /run/rudolf/acct-session.env; fi; }
root() { "$R" run --root -- "$@" 2>&1; }; me() { "$R" run -- "$@" 2>&1; }
outer() { K=$(cat /run/rudolf/debian/init.pid); for p in /proc/[0-9]*; do [ "$(readlink $p/ns/pid 2>/dev/null)" = "$(readlink /proc/$K/ns/pid)" ] && tr '\0' ' ' < $p/cmdline 2>/dev/null | grep -q -- "$1" && echo "${p#/proc/}"; done; true; }
slog() { cat $D/var/log/rudolf-services/1001/$1.log 2>/dev/null; }
as 1001

o=$(root sh -c 'command -v systemctl; ls /run/rudolf-services 2>&1; systemctl list-units')
ok "1. Debian starts: systemctl is Rudolf OS's, and nothing of it runs, though a package had enabled a service of its own (t-root)" "$(has "$o" '^/usr/local/bin/systemctl$' && has "$o" 'No such file' && has "$o" '^0 units listed' && [ -z "$(outer supervise)" ] && echo 1)" "$o"
o=$(me systemctl start t-simple); r=$?
ok "2. without sudo a system service is not started, and the line to use is said" "$([ $r = 1 ] && has "$o" 'sudo systemctl start t-simple' && [ -z "$(outer supervise)" ] && echo 1)" "$r $o"
o=$(root env RUDOLF_TERM=tab1 systemctl start t-simple); r=$?; nap 0.6; s=$(root systemctl status t-simple); l=$(slog t-simple.service)
e=$(root ls -ldn /run/svct/in)   # (by number: Debian's newest base has a user of its own with 998, systemd-network, whose name ls gave)
ok "3. started: as its own user, with its groups, folder, environment and words" "$([ $r = 0 ] && has "$e" '^drwxr-xr-x 2 998 998' && has "$s" 'Active: active (running)' && has "$l" 'up uid=998 gid=998 groups=998,100,997 pwd=/var/lib/svct a=1 b=two words home=/var/lib/svct args=simple two words two words t-simple.service$' && echo 1)" "$r $o $e $s $l"
p=$(outer '/opt/t/loop simple' | head -1)
ok "4. outside Debian it is an unprivileged number (200998), and its supervisor has nothing of the terminal tab it was started from" "$([ "$(awk '/^Uid/{print $2}' /proc/$p/status)" = 200998 ] && q=$(outer supervise) && [ "$(awk '/^Uid/{print $2}' /proc/$q/status)" = 200000 ] && ! tr '\0' '\n' < /proc/$q/environ | grep -q RUDOLF_TERM && echo 1)" "$p $(outer supervise)"
m1=$(root systemctl show -p MainPID --value t-simple); root sh -c "kill -9 $m1"; nap 1; m2=$(root systemctl show -p MainPID --value t-simple)
ok "5. killed, it is started again (Restart=on-failure)" "$([ "$m1" -gt 1 ] && [ "$m2" -gt 1 ] && [ "$m1" != "$m2" ] && [ "$(root systemctl show -p NRestarts --value t-simple)" = 1 ] && echo 1)" "$m1 $m2"
o=$(root systemctl stop t-simple); nap 0.2; d=$(root ls /run/svct); s=$(root systemctl is-active t-simple); r=$?
ok "6. stopped: it was told (TERM) and ended, is not started again, and its runtime folder is gone" "$([ -z "$d" ] && [ "$s" = inactive ] && [ $r = 3 ] && slog t-simple.service | grep -q 'got TERM' && [ -z "$(outer '/opt/t/loop simple')" ] && [ -z "$(outer supervise)" ] && echo 1)" "$o $s $r $(slog t-simple.service)"
o=$(root systemctl start t-fork); r=$?; a=$(outer 'sleep 0.3\|trap ""' | wc -l); m=$(root systemctl show -p MainPID --value t-fork); f=$(root cat /run/fork.pid); x=$(root systemctl stop t-fork); b=$(outer 'trap ""' | wc -l)
ok "7. a service that goes to the background (Type=forking, PIDFile=): its main program is known, and a stop ends also the one in a session of its own that does not listen" "$([ $r = 0 ] && [ "$a" -ge 2 ] && [ -n "$f" ] && [ "$m" = "$f" ] && [ "$b" = 0 ] && echo 1)" "$r $o a=$a m=$m f=$f b=$b $x"
t0=$(date +%s%N); o=$(root systemctl start t-ready); r=$?; t1=$(( ($(date +%s%N) - t0) / 1000000 )); root systemctl reload t-ready; r2=$?; nap 0.3
ok "8. Type=notify: the start waits until the service says it is ready (${t1} ms), and a reload reaches it" "$([ $r = 0 ] && [ $t1 -ge 900 ] && [ $r2 = 0 ] && slog t-ready.service | grep -q 'got HUP' && echo 1)" "$r $r2 $o $(slog t-ready.service)"
o=$(root systemctl start t-never); r=$?
ok "9. one that never says so is ended, and why is said" "$([ $r = 1 ] && has "$o" 'did not say in time' && [ "$(root systemctl is-failed t-never)" = failed ] && [ -z "$(outer 'ready no')" ] && echo 1)" "$r $o"
root systemctl start t-once; s=$(root systemctl status t-once); root systemctl stop t-once; l=$(slog t-once.service)
ok "10. Type=oneshot with RemainAfterExit=: both commands in turn, active (exited), and ExecStop= at the stop" "$(has "$s" 'active (exited)' && has "$l" ' one$' && has "$l" ' two$' && has "$l" ' undone$' && echo 1)" "$s $l"
o=$(root systemctl start t-dep); r=$?; c=$(root systemctl start t-crash); nap 2.5; s=$(root systemctl status t-crash)
ok "11. one that needs another that fails is not started; one that ends again and again is left alone after five starts" "$([ $r = 1 ] && has "$o" 'needs t-bad.service' && has "$s" 'start-limit-hit' && echo 1)" "$r $o $s"
bad=; for q in 't-net:CAP_NET_ADMIN' 't-dev:/dev/kvm' 't-sock:t-sock.socket' 't-own:part of systemd' 't-masked:masked' 't-nothere:not found' 't-inst@:template'; do o=$(root systemctl start "${q%%:*}"); [ $? != 0 ] && has "$o" "${q#*:}" || bad="$bad [$q $o]"; done
ok "12. refused, each with its reason in one line: a right over the network, a device Debian does not have, a socket unit, a part of systemd, a masked one, one that is not there, a bare template" "$([ -z "$bad" ] && [ -z "$(outer 'loop net\|loop dev')" ] && slog t-net.service | grep -q 'not started: .*CAP_NET_ADMIN' && echo 1)" "$bad"
o=$(root systemctl start t-inst@one.two t-other); nap 0.4; l=$(slog t-inst@one.two.service)
ok "13. an instance of a template, and a unit by its other name" "$(has "$l" 'args=inst one.two t-inst$' && [ "$(root systemctl is-active t-root)" = active ] && echo 1)" "$o $l"
o=$(root systemctl start t-walls; touch /tmp/fromout 2>/dev/null); l=$(slog t-walls.service); n=$(has "$l" 'not done here: MemoryMax$' && echo 1)
ok "14. the walls a unit asks for stand: /usr, /etc, /var and / read only, its own folder and ReadWritePaths= not, the home, a closed folder inside a writable one, /tmp and the network not there; what is not done is named in its log" "$(has "$l" 'R /usr/x' && has "$l" 'R /etc/x' && has "$l" 'R /var/lib/x' && has "$l" 'R /x$' && has "$l" 'W /opt/x' && has "$l" 'W /var/lib/walls/x' && has "$l" 'W /tmp/x' && ! has "$l" HOME && ! has "$l" KEY && has "$l" 'tmp=x$' && has "$l" 'NoNewPrivs:.1' && has "$l" 'nets=1$' && [ "$n" = 1 ] && [ ! -e $D/tmp/x ] && echo 1)" "$o $l"
a=$(root /opt/t/reach); root systemctl start t-reach; b=$(slog t-reach.service | grep map= | cut -d' ' -f3-)
ok "15. a service of Debian's root reaches exactly what Debian's root reached before, and nothing of Rudolf OS: $b" "$([ -n "$a" ] && [ "$a" = "$b" ] && [ "$b" = 'raw=0 port80=0 persist=0 rudolfd=0 sysrq=0 sysctl=0 mknod=0 date=0 map=0,200000,1000' ] && echo 1)" "$a / $b"
root rm -f /var/tmp/ticks; t0=$(date +%s); root systemctl start t-tick.timer; s=$(root systemctl list-timers); nap 4.5; n=$(root sh -c 'wc -l < /var/tmp/ticks'); e1=$(( $(date +%s) - t0 )); root systemctl stop t-tick.timer; root rm -f /var/tmp/ticks; root systemctl start t-cal.timer; nap 3.5; n2=$(root sh -c 'wc -l < /var/tmp/ticks'); root systemctl stop t-cal.timer; nap 1.2; n3=$(root sh -c 'wc -l < /var/tmp/ticks'); nap 1.5; n4=$(root sh -c 'wc -l < /var/tmp/ticks')
ok "16. timers: after a time and again ($n in $e1 s), by the calendar ($n2 in 3.5 s), none once stopped" "$(has "$s" t-tick.timer && [ "$n" -ge 3 ] && [ "$n" -le $((e1 + 1)) ] && [ "$n2" -ge 2 ] && [ "$n2" -le 5 ] && [ "$n3" = "$n4" ] && echo 1)" "$s $n $n2 $n3 $n4"
root systemctl start t-noisy; s=$(root systemctl status t-noisy | od -c | grep -c 033); z=$(ls -l $D/var/log/rudolf-services/1001/t-noisy.service.log* | awk '{s+=$5; if ($5 > m) m = $5} END {print NR, s, m}'); set -- $z
ok "17. a log stays small (about 3.6 MB written: $1 files, the largest $3 bytes), and what a program wrote cannot steer the terminal that shows it" "$([ "$s" = 0 ] && [ $1 = 2 ] && [ $3 -lt 1100000 ] && echo 1)" "$z esc=$s"
o=$(root env DPKG_MAINTSCRIPT_PACKAGE=x systemctl enable --now t-simple); r=$?
ok "18. a package's own script starts and enables nothing, and is not failed for it" "$([ $r = 0 ] && has "$o" 'sudo systemctl enable --now' && [ "$(root systemctl is-active t-simple)" = inactive ] && [ "$(root systemctl is-enabled t-simple)" = disabled ] && echo 1)" "$r $o"
o=$(me systemctl --user enable --now t-mine); r=$?; nap 0.4; l=$(cat /home/acct1001/.local/state/rudolf-services/t-mine.service.log); p=$(outer 'loop mine' | head -1)
ok "19. a service of the person's own (--user): as them (the account's number outside), no password" "$([ $r = 0 ] && has "$l" 'up uid=1000 .*home=/home/rudolf args=mine /home/rudolf' && [ "$(awk '/^Uid/{print $2}' /proc/$p/status)" = 1001 ] && echo 1)" "$r $o $l"
o=$(root systemctl --user status t-mine; me systemctl poweroff); ok "20. --user with sudo, and turning the computer off, are refused in words" "$(has "$o" 'without sudo' && has "$o" 'Start menu' && echo 1)" "$o"
# ---- what starts with Debian, and for whom
root systemctl stop t-root; o=$(root systemctl enable --now t-simple t-tick.timer); root rm -f /var/tmp/bye-simple; "$R" stop; b=$(cat $D/var/tmp/bye-simple 2>/dev/null); nap 0.5
ok "21. Debian stops: its services are told first and end by themselves" "$([ "$b" = bye ] && [ -z "$(ps -eo args | grep '[o]pt/t/loop')" ] && echo 1)" "$o bye=$b"
me true; nap 1.5; s=$(root systemctl list-units)
ok "22. Debian starts again: what the account enabled runs (two of the system's, one of its own), and nothing else" "$(has "$s" '^t-simple.service .*running' && has "$s" '^t-tick.timer .*waiting' && has "$s" '^2 units' && [ "$(me systemctl --user is-active t-mine)" = active ] && echo 1)" "$s"
as 1002; "$R" rebind; me true; nap 1.5; s=$(root systemctl list-units); o=$(root systemctl is-enabled t-simple); u=$(me systemctl --user list-units)
ok "23. another account signs in: none of the first one's services starts for it, and none counts as enabled" "$(has "$s" '^0 units' && has "$u" '^0 units' && [ "$o" = disabled ] && [ -z "$(outer supervise)" ] && echo 1)" "$s $o $u"
as 0; "$R" rebind; me true; nap 1; s=$(root systemctl list-units); o=$(root systemctl enable t-simple); r=$?
ok "24. nobody with an account of their own (a guest): nothing starts, and nothing can be enabled" "$(has "$s" '^0 units' && [ $r = 1 ] && has "$o" 'signed in' && echo 1)" "$s $r $o"
as 1001; "$R" rebind; me true; nap 1.5; o=$(root systemctl is-active t-simple); root systemctl disable --now t-simple t-tick.timer >/dev/null; me systemctl --user disable --now t-mine >/dev/null; "$R" stop; me true; nap 1; s=$(root systemctl list-units)
ok "25. the first account again: its services are back; once disabled, none starts" "$([ "$o" = active ] && has "$s" '^0 units' && [ -z "$(outer supervise)" ] && echo 1)" "$o $s"
# ---- hostile: the person's own folder may say anything; Debian's root is not to be led by it
t0=$(date +%s%N); "$R" stop; base=$(( ($(date +%s%N) - t0) / 1000000 ))
me sh -c 'mkdir -p /run/user/1000/rudolf-services; cd /run/user/1000/rudolf-services; ln -s /etc/shadow x.service.lock; mkfifo y.service.lock; printf "active=active\npid=1\n" > z.service.state; : > z.service.lock'; "$R" run --root --bg -- perl -MFcntl -e '$0="victim"; open(F, ">>", "/run/user/1000/rudolf-services/v.service.lock"); $l = pack("s s l! l! l", F_WRLCK, 0, 0, 0, 0); fcntl(F, F_SETLK, $l) or die; $SIG{TERM} = sub { open(G, ">", "/var/tmp/hit"); }; sleep 1 for 1..300'; nap 0.7
rm -f $D/var/tmp/hit; t0=$(date +%s%N); timeout 20 "$R" stop; t1=$(( ($(date +%s%N) - t0) / 1000000 ))
ok "26. links, pipes and false states in the person's folder: the stop is not held up ($t1 ms; $base with none), and a process of root's that is not theirs is not signalled" "$([ $t1 -lt $((base + 1000)) ] && [ ! -e $D/var/tmp/hit ] && echo 1)" "$t1 $(ls $D/var/tmp)"
mkdir -p $D/usr/local/bin; "$R" stop; rm -f $D/usr/local/bin/systemctl; printf '#!/bin/sh\necho mine\n' > $D/usr/local/bin/systemctl; chmod 755 $D/usr/local/bin/systemctl; chown 200000:200000 $D/usr/local/bin/systemctl; o=$(me systemctl x); "$R" stop; rm $D/usr/local/bin/systemctl
ok "27. a systemctl the person put there is left alone" "$([ "$o" = mine ] && echo 1)" "$o"
# ---- for Task Manager (rudolf-svchook.h: rudolf-debian services, service)
j() { "$R" services 2>&1 | python3 -I -c "
import json,sys
try: d=json.load(sys.stdin); S={x['unit']:x for x in d['services']}; print(1 if ($1) else json.dumps(d))
except Exception as e: print('no JSON', e)"; }
o=$(j "not d['running'] and d['services']==[] and not d['incomplete']"); ok "28. Debian is not running: the list says so and does not start it" "$([ "$o" = 1 ] && [ ! -e /run/rudolf/debian/init.pid ] && echo 1)" "$o"
root systemctl start t-simple t-bad t-once >/dev/null; me systemctl --user start t-mine; root systemctl enable t-tick.timer >/dev/null
o=$(j "d['running'] and not d['incomplete'] and [(S[u]['own'],S[u]['active'],S[u]['sub'],S[u]['enabled']) for u in ('t-simple.service','t-bad.service','t-once.service','t-mine.service','t-tick.timer')]==[(False,'active','running',False),(False,'failed','failed',False),(False,'active','exited',False),(True,'active','running',False),(False,'inactive','dead',True)] and len(S)==5 and S['t-simple.service']['desc']=='A simple one' and S['t-simple.service']['since']>1700000000")
ok "29. the list: one running, one failed, one done, the person's own, and one that is enabled and has not run" "$([ "$o" = 1 ] && echo 1)" "$o"
o=$("$R" service stop t-simple.service 2>&1); r=$?; a=$(j "S['t-simple.service']['active']=='inactive'"); "$R" service restart t-simple.service; r2=$?; b=$(j "S['t-simple.service']['active']=='active'"); q=$(outer 'supervise t-simple'); u=$(awk '/^Uid/{print $2}' /proc/$q/status); m=$("$R" service restart t-mine.service --user 2>&1); r3=$?
ok "30. stopped (it stays in the list), and started again: kept by Debian's root as before (200000), and it goes on after the request; the person's own too" "$([ $r$r2$r3 = 000 ] && [ "$a$b" = 11 ] && [ "$u" = 200000 ] && echo 1)" "$r $r2 $r3 $o $a $b $u $m"
o=$("$R" service stop t-simple.service --user 2>&1); r=$?; a=$(j "S['t-simple.service']['active']=='active'"); o2=$("$R" service restart t-gone.service 2>&1); r2=$?; bad=; for n in --now -H ../../etc/x.service /etc/x.service 'a b.service' t-simple x.socket ''; do "$R" service stop "$n" >/dev/null 2>&1; [ $? = 1 ] || bad="$bad [$n]"; done
ok "31. asked for as the person's, one of Debian's root is not stopped; one that is not there is said; a name that is an option or a path is refused" "$([ $r != 0 ] && [ "$a" = 1 ] && [ $r2 = 1 ] && has "$o2" 'not found' && [ -z "$bad" ] && echo 1)" "$r $o $a $r2 $o2 $bad"
root systemctl start t-slow; t0=$(date +%s%N); "$R" service stop t-slow.service; r=$?; t1=$(( ($(date +%s%N) - t0) / 1000000 )); a=$(j "S['t-slow.service']['active']=='deactivating'"); nap 5; b=$(j "S['t-slow.service']['active']=='inactive'")
ok "32. one that takes its time to end: the answer comes meanwhile ($t1 ms, and says so), and it ends by itself" "$([ $r = 2 ] && [ $t1 -lt 3500 ] && [ "$a$b" = 11 ] && echo 1)" "$r $t1 $a $b"
as 1002; o=$(j "not d['running'] and d['services']==[]"); e=$("$R" service stop t-simple.service 2>&1); r=$?; as 1001; a=$(j "S['t-simple.service']['active']=='active'")
ok "33. another account, while the first one's Debian is still there: it sees none of its services and stops none" "$([ "$o" = 1 ] && [ $r = 1 ] && has "$e" 'not running' && [ "$a" = 1 ] && echo 1)" "$o $r $e $a"
# hostile: Debian's root puts programs of its own in rudolf-svc's place
fake() { printf '%s\n' "$1" > $D/opt/t/fake; chmod 755 $D/opt/t/fake; }; fake '#!/bin/sh'; x=$(root mount --bind /opt/t/fake /run/rudolf-os/svc)
fake '#!/bin/sh
exec sleep 777'; t0=$(date +%s%N); o=$(j "d['incomplete'] and d['services']==[]"); t1=$(( ($(date +%s%N) - t0) / 1000000 )); p=$(outer 'sleep 777'); fake '#!/bin/sh
exec yes'; o2=$(j "d['incomplete'] and d['services']==[]"); nap 0.3; p2=$(outer '^yes')
ok "34. a Debian whose root answers in rudolf-svc's place, never or without an end: the list ends by itself ($t1 ms), says it is not whole, and leaves nothing running" "$([ -z "$x" ] && [ "$o$o2" = 11 ] && [ $t1 -lt 8000 ] && [ -z "$p$p2" ] && echo 1)" "$x $o $o2 $t1 $p $p2"
fake '#!/bin/sh
printf "a.service\tactive\trunning\t1\t1\t<b>\"\\\\\377\033[2J\n--now.service\tactive\trunning\t1\t1\tx\n"; id -u >&2; ls /persist /run/rudolf 2>&1 | head -c 200 > /var/tmp/sees; grep Cap /proc/self/status >> /var/tmp/sees; ls /proc/self/fd | wc -l >> /var/tmp/sees'
o=$(j "list(S)==['a.service'] and S['a.service']['desc'].startswith('<b>') and '\\x1b' not in S['a.service']['desc']"); v=$(cat $D/var/tmp/sees)
ok "35. ...or with lines of its own: only the shape and the names allowed get out, and that program sees no more than any of Debian's (none of Rudolf OS's folders, no open file of ours)" "$([ "$o" = 1 ] && has "$v" 'No such file' && ! has "$v" acct-session && [ "$(echo "$v" | tail -1)" -le 4 ] && echo 1)" "$o $v"
root umount /run/rudolf-os/svc; o=$(j "'t-simple.service' in S"); root systemctl disable t-tick.timer >/dev/null; ok "36. and as before once it is taken away" "$([ "$o" = 1 ] && echo 1)" "$o"
if [ -n "$APT" ]; then
	"$R" stop; o=$(root sh -c 'ls /etc/systemd/system/multi-user.target.wants; systemctl list-units'); ok "37. Debian's redis-server, nginx and cron, enabled by their packages: not started by themselves" "$(has "$o" redis && has "$o" '^0 units' && echo 1)" "$o"
	o=$(root systemctl start redis-server); r=$?; a=$(root redis-cli ping); root redis-cli set k v >/dev/null; root systemctl restart redis; b=$(root redis-cli get k); p=$(outer redis-server | tail -1)
	ok "38. redis-server (Type=notify, User=redis, 20 walls): answers, keeps its data over a restart, runs as Debian's redis" "$([ $r = 0 ] && [ "$a" = PONG ] && [ "$b" = v ] && [ "$(awk '/^Uid/{print $2}' /proc/$p/status)" -gt 200000 ] && echo 1)" "$r $o $a $b $(slog redis-server.service | tail -5)"
	root sed -i 's/listen 80 /listen 8680 /;/listen \[::\]:80 /d' /etc/nginx/sites-available/default; o=$(root systemctl start nginx); r=$?; a=$(me bash -c 'exec 3<>/dev/tcp/127.0.0.1/8680; printf "GET / HTTP/1.0\r\n\r\n" >&3; cat <&3' | grep -c 'Welcome to nginx'); root systemctl reload nginx; r2=$?; root systemctl stop nginx
	ok "39. nginx (Type=forking, on port 8680): its page is served, reloaded, and all of it ended" "$([ $r = 0 ] && [ "$a" -ge 1 ] && [ $r2 = 0 ] && [ -z "$(outer nginx)" ] && echo 1)" "$r $r2 $a $o $(slog nginx.service | tail -5)"
	o=$(root systemctl enable --now cron); r=$?; "$R" stop; me true; nap 1; s=$(root systemctl is-active cron); ok "40. cron: enabled, it is there when Debian starts again" "$([ $r = 0 ] && [ "$s" = active ] && echo 1)" "$r $o $s $(slog cron.service | tail -3)"
else echo "NOT TRIED: Debian's own packages (NOAPT)"; fi
"$R" stop; echo "$((N-F))/$N passed"; [ "$F" = 0 ]
EOF
