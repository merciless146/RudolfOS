#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 10, item 7; the owner, 2026-12-26): debugging tools in Debian.
# What is tested, on real Debian 13 in rudolf-debian (Debian's minimal image as mkdebian.sh takes it, mkdebian.sh's own
# Rudolf OS settings, then apt-get install sudo strace gdb linux-perf), against the kernel rules the plan names:
#   - Yama ptrace_scope 1: strace, gdb and sudo gdb -p on Debian's own processes work; strace -p / gdb -p on a sibling
#     process of the same user is refused (Operation not permitted)
#   - perf_event_paranoid 2: perf stat / perf record on the account's own programs and processes work; kernel events
#     (cycles:k), system-wide recording (-a), tracepoints, perf probe (kprobes) and sudo perf cycles:k are refused
#   - kernel tracing interfaces stay closed: no writable tracefs kprobe_events, mounting tracefs is refused, bpf() refused
#   - rudolfd's layer-1 confinement filter (iso/sys/rudolfd-confine.inc, confine_boot), compiled into a small wrapper here:
#     in its default "log" mode everything above still works; in "on" mode (EPERM, then the capabilities rudolfd drops)
#     strace, gdb and sudo gdb -p still work, but perf_event_open is in CONFINE_TREE_DENY, so perf is refused. That last
#     check records the known refusal; it does not change rudolfd, Yama, the kernel options or rudolf-debian's rights.
# Needs root, gcc, git, python3, unshare, chroot, tar. Host kernel needs Yama 1 and perf_event_paranoid 2 (Rudolf OS's
# kernel values; the GitHub workflow sets perf_event_paranoid=2 on its throw-away runner, where Ubuntu's kernel uses 4).
#   sudo sh iso/qt/host/debdebug165_t.sh
set -u
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; SYS=$ISO/sys
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in gcc git python3 unshare chroot tar gzip; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
YS=$(cat /proc/sys/kernel/yama/ptrace_scope 2>/dev/null || true)
PP=$(cat /proc/sys/kernel/perf_event_paranoid 2>/dev/null || true)
if [ "$YS" != 1 ] || [ "$PP" != 2 ]; then
	echo "FAIL prerequisites: host kernel has yama.ptrace_scope=${YS:-missing} (test needs 1) and perf_event_paranoid=${PP:-missing} (test needs 2)"
	exit 1
fi
T=$(mktemp -d /tmp/debdebug165.XXXXXX); chmod 755 "$T"
trap 'rm -rf "$T"' EXIT
# Build everything before the private mount namespace hides /home (the checkout may live there).
gcc -O2 -w -o "$T/rudolf-debian" "$SYS/rudolf-debian.c" -lcrypto -ldl 2>"$T/cc.txt" || { cat "$T/cc.txt"; echo "FAIL build rudolf-debian"; exit 1; }
cat > "$T/conf.c" <<'C'
/* rudolfd's layer-1 filter (confine_boot: CONFINE_TREE_DENY / CONFINE_TREE_DROP) on a small wrapper, for the test.
   With proper root (CAP_SYS_ADMIN) cf_seccomp installs without no_new_privs, as rudolfd does, so set-user-ID sudo inside
   Debian still gains root there. */
#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#ifndef RUN
#define RUN "/run/rudolf"
#endif
#ifndef PERSIST
#define PERSIST "/persist"
#endif
#include "rudolf-confine.h"
#include "rudolfd-confine-tables.h"
int main(int argc, char **argv)
{
	if (argc < 3) return 2;
	int mode = !strcmp(argv[1], "on") ? CF_ON : !strcmp(argv[1], "log") ? CF_LOG : CF_OFF;
	if (mode == CF_ON) cf_caps_bound(~CONFINE_TREE_DROP);
	if (mode != CF_OFF) {
		int nd = 0, nd32 = 0;
		while (CONFINE_TREE_DENY[nd] >= 0) nd++;
		while (CONFINE_TREE_DENY32[nd32] >= 0) nd32++;
		if (cf_seccomp(CONFINE_TREE_DENY, nd, CONFINE_TREE_DENY32, nd32, 0, mode)) { perror("seccomp"); return 1; }
	}
	execvp(argv[2], argv + 2);
	perror("execvp");
	return 127;
}
C
gcc -O2 -w -I"$SYS" -o "$T/conf" "$T/conf.c" 2>"$T/cc.txt" || { cat "$T/cc.txt"; echo "FAIL build the confinement wrapper"; exit 1; }
cat > "$T/target.c" <<'C'
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
__attribute__((noinline)) int add(int a, int b) { volatile int s = a + b; return s; }
int main(int argc, char **argv)
{
	if (argc > 1 && !strcmp(argv[1], "wait")) { for (;;) pause(); }
	if (argc > 1 && !strcmp(argv[1], "busy")) { volatile unsigned long x = 0; for (;;) x++; }
	printf("value=%d\n", add(20, 22));
	return 0;
}
C
gcc -O0 -g -static -no-pie -fno-pie -w -o "$T/target" "$T/target.c" 2>"$T/cc.txt" || { cat "$T/cc.txt"; echo "FAIL build the target"; exit 1; }
cat > "$T/bpfprobe.c" <<'C'
#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/syscall.h>
#include <linux/bpf.h>
/* (review of #1568: a request that would work where bpf() is open, the smallest map: an empty one fails there too, with EINVAL) */
int main(void)
{
	union bpf_attr a; memset(&a, 0, sizeof a); a.map_type = BPF_MAP_TYPE_ARRAY; a.key_size = 4; a.value_size = 4; a.max_entries = 1;
	long r = syscall(SYS_bpf, BPF_MAP_CREATE, &a, sizeof a);
	printf("bpf=%ld errno=%d %s\n", r, errno, strerror(errno));
	return r != -1;
}
C
gcc -O1 -w -static -no-pie -fno-pie -o "$T/bpfprobe" "$T/bpfprobe.c" 2>"$T/cc.txt" || { cat "$T/cc.txt"; echo "FAIL build bpfprobe"; exit 1; }
python3 -I - "$ISO/systools/mkdebian.sh" "$T/settings.sh" <<'P' || { echo "FAIL extract mkdebian settings"; exit 1; }
import sys
s = open(sys.argv[1]).read(); a = s.index('# ---- Rudolf OS settings'); b = s.index('mkdir -p "$OUT"')
open(sys.argv[2], 'w').write('set -e\nVER=13\n' + s[a:b])
P
mkdir -p "$T/iso/sys/root/usr/lib/rudolf"
cp "$SYS/root/usr/lib/rudolf/debian-sudo" "$SYS/root/usr/lib/rudolf/debian-cnf" "$T/iso/sys/root/usr/lib/rudolf/"
cat > "$T/dbg.sh" <<'S'
#!/bin/sh
# Runs inside Debian as user 1000 (or with --root for tracefs). Not a secret: the test password.
PW='debdebug165-pw'
cd /home/rudolf || exit 1
case "$1" in
info)
	echo "UID=$(id -u)"
	echo "YAMA=$(cat /proc/sys/kernel/yama/ptrace_scope 2>/dev/null)"
	echo "PARANOID=$(cat /proc/sys/kernel/perf_event_paranoid 2>/dev/null)"
	echo "NNP=$(sed -n 's/^NoNewPrivs:[[:space:]]*//p' /proc/self/status)"
	echo "SUDO=$(stat -c '%a %u' /usr/bin/sudo 2>/dev/null)"
	./target; echo "RC=$?"
	;;
strace-child)
	strace -f -e trace=write -o /tmp/strace.log ./target; rc=$?
	echo "RC=$rc"
	if grep -F 'write(1, "value=42\n"' /tmp/strace.log >/dev/null 2>&1; then echo "TRACE=yes"; else echo "TRACE=no"; head -5 /tmp/strace.log 2>/dev/null; fi
	;;
gdb-child)
	gdb -q -batch -ex 'break add' -ex run -ex 'print a' -ex 'print b' -ex continue ./target 2>&1
	echo "RC=$?"
	;;
yama)
	./target wait & P=$!
	sleep 0.1
	strace -p "$P" -o /tmp/strace.attach > /tmp/strace.attach.out 2>&1; sr=$?
	gdb -q -batch -p "$P" -ex 'bt' > /tmp/gdb.attach.out 2>&1; gr=$?
	kill "$P" 2>/dev/null; wait "$P" 2>/dev/null
	echo "STRACE_RC=$sr"; cat /tmp/strace.attach.out
	echo "GDB_RC=$gr"; cat /tmp/gdb.attach.out
	;;
sudo-attach)
	./target wait & P=$!
	sleep 0.1
	printf '%s\n' "$PW" | sudo -S gdb -q -batch -p "$P" -ex 'print 1+1' -ex 'shell id -u' > /tmp/sudo.gdb.out 2>&1; rc=$?
	kill "$P" 2>/dev/null; wait "$P" 2>/dev/null
	echo "RC=$rc"; cat /tmp/sudo.gdb.out
	;;
perf-child)
	perf stat -e task-clock:u ./target > /tmp/perf.stat.out 2>&1; sr=$?
	perf record -e task-clock:u -o /tmp/perf.data ./target > /tmp/perf.rec.out 2>&1; rr=$?
	echo "STAT_RC=$sr"; cat /tmp/perf.stat.out
	echo "REC_RC=$rr"; cat /tmp/perf.rec.out
	if [ -s /tmp/perf.data ]; then echo "DATA=yes"; else echo "DATA=no"; fi
	;;
perf-own)
	./target busy & P=$!
	sleep 0.1
	perf stat -e task-clock:u -p "$P" -- sleep 0.4 > /tmp/perf.own.out 2>&1; rc=$?
	kill "$P" 2>/dev/null; wait "$P" 2>/dev/null
	echo "RC=$rc"; cat /tmp/perf.own.out
	;;
perf-kernel)
	perf stat -e cycles:k ./target > /tmp/perf.k1 2>&1; k1=$?
	perf record -a -o /tmp/perf.all -- sleep 0.1 > /tmp/perf.k2 2>&1; k2=$?
	perf record -e sched:sched_switch -o /tmp/perf.tp -- sleep 0.1 > /tmp/perf.k3 2>&1; k3=$?
	perf probe vfs_read > /tmp/perf.k4 2>&1; k4=$?
	printf '%s\n' "$PW" | sudo -S perf stat -e cycles:k ./target > /tmp/perf.k5 2>&1; k5=$?
	echo "K1=$k1"; head -3 /tmp/perf.k1
	echo "K2=$k2"; head -3 /tmp/perf.k2
	echo "K3=$k3"; head -5 /tmp/perf.k3
	echo "K4=$k4"; head -5 /tmp/perf.k4
	echo "K5=$k5"; head -5 /tmp/perf.k5
	;;
tracefs)
	kp=closed
	if [ -w /sys/kernel/tracing/kprobe_events ] 2>/dev/null || [ -w /sys/kernel/debug/tracing/kprobe_events ] 2>/dev/null; then kp=writable; fi
	echo "KPROBE=$kp"
	for d in /sys/kernel/tracing /sys/kernel/debug/tracing; do if [ -e "$d" ]; then echo "TRACING=$d"; fi; done
	mkdir -p /tmp/tracefs
	mount -t tracefs tracefs /tmp/tracefs > /tmp/trmount.out 2>&1; echo "MOUNT_RC=$?"
	;;
bpf)
	./bpfprobe; echo "RC=$?"
	;;
esac
S
unshare -m --propagation private sh -s "$T" "$YS" "$PP" "${DEBIAN_ARTIFACTS:-}" <<'EOF'
T=$1; YS=$2; PP=$3; ART=$4
set -u
N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 0 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $(printf '%s' "$3" | head -c 900)}"; F=$((F+1)); fi; }
has() { printf '%s\n' "$1" | grep -q -- "$2"; }
hasx() { printf '%s\n' "$1" | grep -qx -- "$2"; }
nz() { [ -n "$1" ] && [ "$1" != 0 ]; }
R="$T/rudolf-debian"
trap '"$R" stop >/dev/null 2>&1 || true' EXIT
PW='debdebug165-pw'
mkdir -p /persist /home /run || { echo "FAIL make private mount points"; exit 1; }
mount -t tmpfs -o mode=0755 t /persist || { echo "FAIL tmpfs /persist"; exit 1; }
mount -t tmpfs -o mode=0755 t /home || { echo "FAIL tmpfs /home"; exit 1; }
mount -t tmpfs -o mode=0755 t /run || { echo "FAIL tmpfs /run"; exit 1; }
mkdir -p /run/rudolf || { echo "FAIL /run/rudolf"; exit 1; }
D=/persist/debian
SRC=${ART:-$T/art}
if [ ! -f "$SRC/trixie/oci/blobs/rootfs.tar.gz" ]; then
	git clone -q --depth 1 --branch dist-amd64 --filter=blob:none --sparse https://github.com/debuerreotype/docker-debian-artifacts "$SRC" </dev/null 2>/dev/null && git -C "$SRC" sparse-checkout set trixie </dev/null 2>/dev/null || { echo "SKIP: Debian's image could not be fetched"; echo "0/0 passed"; exit 0; }
fi
mkdir -p "$D" && tar -C "$D" --numeric-owner -xzf "$SRC/trixie/oci/blobs/rootfs.tar.gz" || { echo "FAIL the Debian image"; exit 1; }
R=$D HERE=$T/iso bash "$T/settings.sh" > "$T/settings.log" 2>&1 || { echo "FAIL mkdebian.sh's settings"; tail -20 "$T/settings.log"; exit 1; }
cp -L /etc/resolv.conf "$D/etc/resolv.conf" 2>/dev/null || true
mkdir -p "$D/dev/pts" "$D/proc"
mount --bind /proc "$D/proc" && mount --bind /dev "$D/dev" && mount --bind /dev/pts "$D/dev/pts" || { echo "FAIL bind /proc and /dev"; exit 1; }
chroot "$D" /usr/bin/env -i PATH=/usr/sbin:/usr/bin:/sbin:/bin DEBIAN_FRONTEND=noninteractive HOME=/root TERM=dumb sh -c 'apt-get -q update && apt-get -q install -y --no-install-recommends sudo strace gdb linux-perf ca-certificates && apt-get clean' > "$T/apt.log" 2>&1 < /dev/null
ARC=$?
printf 'root:%s\nrudolf:%s\n' "$PW" "$PW" | chroot "$D" /usr/sbin/chpasswd >> "$T/apt.log" 2>&1
CRC=$?
for m in dev/pts dev proc; do umount -l "$D/$m" 2>/dev/null || true; done
if [ "$ARC" != 0 ] || [ "$CRC" != 0 ]; then echo "FAIL prepare real Debian (apt or chpasswd)"; tail -40 "$T/apt.log"; exit 1; fi
echo 13 > "$D/etc/rudolf-debian"
touch "$D/.rudolf-ready"
mkdir -p /persist/home/rudolf /home/rudolf
cp "$T/target" "$T/dbg.sh" "$T/bpfprobe" /persist/home/rudolf/
chown -R 1000:1000 /persist/home/rudolf
chmod 755 /persist/home/rudolf/target /persist/home/rudolf/dbg.sh /persist/home/rudolf/bpfprobe
mount --bind /persist/home/rudolf /home/rudolf || { echo "FAIL bind /home/rudolf"; exit 1; }
( cd "$D" && find . -xdev \( -perm -4000 -o -perm -2000 \) -printf '%m %p\n' ) > "$T/modes"
chown -R 200000:200000 "$D" || { echo "FAIL chown rootfs"; exit 1; }
while read -r m p; do chmod "$m" "$D/$p"; done < "$T/modes"

run() { "$R" run -- sh /home/rudolf/dbg.sh "$1" 2>&1; }
run_root() { "$R" run --root -- sh /home/rudolf/dbg.sh "$1" 2>&1; }
run_conf() { m=$1; shift; "$T/conf" "$m" "$R" run -- sh /home/rudolf/dbg.sh "$1" 2>&1; }

ok "1. host kernel rules: yama.ptrace_scope $YS (needs 1) and perf_event_paranoid $PP (needs 2)" "$([ "$YS" = 1 ] && [ "$PP" = 2 ] && echo 0 || echo 1)" "YS=$YS PP=$PP"

o=$(run info); c=0
hasx "$o" 'UID=1000' || c=1
hasx "$o" 'YAMA=1' || c=1
hasx "$o" 'PARANOID=2' || c=1
hasx "$o" 'NNP=0' || c=1
hasx "$o" 'SUDO=4755 0' || c=1
hasx "$o" 'RC=0' || c=1
hasx "$o" 'value=42' || c=1
ok "2. real Debian 13 in rudolf-debian: uid 1000, Yama 1, perf_event_paranoid 2, no_new_privs 0, /usr/bin/sudo is 4755 root, the target runs" "$c" "$o"

o=$(run strace-child); c=0
hasx "$o" 'RC=0' || c=1
hasx "$o" 'TRACE=yes' || c=1
hasx "$o" 'value=42' || c=1
ok "3. strace -f traces a program it starts as the user (the write syscall is seen, target exits 0)" "$c" "$o"

o=$(run gdb-child); c=0
has "$o" '^\$1 = 20$' || c=1
has "$o" '^\$2 = 22$' || c=1
hasx "$o" 'value=42' || c=1
hasx "$o" 'RC=0' || c=1
ok "4. gdb debugs a program it starts as the user: breakpoint in add, arguments 20 and 22, value 42, exit 0" "$c" "$o"

o=$(run yama)
s=$(printf '%s\n' "$o" | sed -n 's/^STRACE_RC=//p' | head -1)
g=$(printf '%s\n' "$o" | sed -n 's/^GDB_RC=//p' | head -1)
c=0; nz "$s" || c=1; nz "$g" || c=1
[ "$(printf '%s\n' "$o" | grep -c 'Operation not permitted')" -ge 2 ] || c=1
ok "5. Yama 1 refuses attaching as the same user: strace -p and gdb -p on a sibling process fail with Operation not permitted" "$c" "$o"

o=$(run sudo-attach); c=0
has "$o" '^\$1 = 2$' || c=1
hasx "$o" '0' || c=1
hasx "$o" 'RC=0' || c=1
ok "6. sudo gdb -p attaches to the user's running process as Debian's root: it prints \$1 = 2, gdb runs as uid 0, exit 0" "$c" "$o"

o=$(run perf-child); c=0
hasx "$o" 'STAT_RC=0' || c=1
hasx "$o" 'REC_RC=0' || c=1
hasx "$o" 'DATA=yes' || c=1
has "$o" 'task-clock:u' || c=1
has "$o" 'Access to performance monitoring' && c=1
ok "7. perf on the user's own program at perf_event_paranoid 2: perf stat and perf record with task-clock:u succeed" "$c" "$o"

o=$(run perf-own); c=0
hasx "$o" 'RC=0' || c=1
printf '%s\n' "$o" | grep -Eq '^[[:space:]]*[0-9]+(\.[0-9]+)? msec task-clock:u' || c=1
has "$o" '<not counted>' && c=1
ok "8. perf measures the account's own running process as the same user (perf stat -p PID): task-clock counted, exit 0" "$c" "$o"

o=$(run perf-kernel)
k1=$(printf '%s\n' "$o" | sed -n 's/^K1=//p' | head -1); k2=$(printf '%s\n' "$o" | sed -n 's/^K2=//p' | head -1)
k3=$(printf '%s\n' "$o" | sed -n 's/^K3=//p' | head -1); k4=$(printf '%s\n' "$o" | sed -n 's/^K4=//p' | head -1)
k5=$(printf '%s\n' "$o" | sed -n 's/^K5=//p' | head -1)
c=0; nz "$k1" || c=1; nz "$k2" || c=1; nz "$k3" || c=1; nz "$k4" || c=1; nz "$k5" || c=1
has "$o" 'Access to performance monitoring' || c=1
ok "9. kernel profiling stays refused at perf_event_paranoid 2: perf stat cycles:k, perf record -a, a tracepoint, perf probe (kprobe) and sudo perf cycles:k all fail" "$c" "$o"

o=$(run_root tracefs); b=$(run bpf)
mr=$(printf '%s\n' "$o" | sed -n 's/^MOUNT_RC=//p' | head -1)
c=0
hasx "$o" 'KPROBE=closed' || c=1
nz "$mr" || c=1
printf '%s\n' "$b" | grep -Eq '^bpf=-1 errno=(1|13|38) ' || c=1   # (EPERM, EACCES, ENOSYS: refused; any other error is not a refusal)
hasx "$b" 'RC=0' || c=1
ok "10. kernel tracing stays off: no writable tracefs kprobe_events, mounting tracefs is refused (even as Debian root), bpf() is refused" "$c" "tracefs: $o / bpf: $b"

o=$(run_conf log perf-child); c=0
hasx "$o" 'STAT_RC=0' || c=1
hasx "$o" 'REC_RC=0' || c=1
hasx "$o" 'DATA=yes' || c=1
ok "11. through rudolfd's layer-1 filter in 'log' mode (the build's default): perf stat and record on the user's own process still work" "$c" "$o"

o=$(run_conf log sudo-attach); c=0
has "$o" '^\$1 = 2$' || c=1
hasx "$o" '0' || c=1
hasx "$o" 'RC=0' || c=1
ok "12. through rudolfd's layer-1 filter in 'log' mode: sudo gdb -p still works" "$c" "$o"

s=$(run_conf on strace-child); g=$(run_conf on gdb-child); a=$(run_conf on sudo-attach); c=0
hasx "$s" 'RC=0' || c=1
hasx "$s" 'TRACE=yes' || c=1
hasx "$g" 'RC=0' || c=1
has "$g" '^\$1 = 20$' || c=1
has "$a" '^\$1 = 2$' || c=1
hasx "$a" '0' || c=1
hasx "$a" 'RC=0' || c=1
ok "13. with rudolfd's layer-1 filter as 'on' (EPERM, plus the capabilities it drops): strace, gdb and sudo gdb -p still work" "$c" "strace: $s / gdb: $g / sudo: $a"

o=$(run_conf on perf-child); c=0
hasx "$o" 'STAT_RC=0' && c=1
hasx "$o" 'REC_RC=0' && c=1
hasx "$o" 'DATA=no' || c=1
printf '%s\n' "$o" | grep -Eq 'No permission|Permission|not permitted|Access to performance' || c=1
ok "14. KNOWN, reported and not changed here: with rudolfd's layer-1 filter as 'on', perf is refused (perf_event_open is in CONFINE_TREE_DENY; no permission to enable task-clock:u)" "$c" "$o"

"$R" stop >/dev/null 2>&1 || true
echo "$((N-F))/$N passed"
[ "$F" = 0 ]
EOF
