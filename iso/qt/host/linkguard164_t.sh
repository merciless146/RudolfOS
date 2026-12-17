#!/bin/sh
# 1.6.4 (the review of #1330, 2026-12-17): the kernel's guards against link tricks in shared folders (fs.protected_hardlinks,
# protected_symlinks, protected_fifos, protected_regular), which the kernel leaves off and Rudolf OS had never turned on: rudolf-init
# sets them before anything else starts, and the self-test says if one is off. And root's scripts keep no fixed name in /tmp, where
# another account could have put a link first. rudolf-init's own lines are run with stand-ins; no root needed.   sh linkguard164_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); TOP=$HERE/../..; INIT=$TOP/sys/root/sbin/rudolf-init; L=$TOP/sys/root/usr/lib/rudolf
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; P=0; F=0
ok() { if [ "$2" = 0 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
# rudolf-init's block, with /proc/sys/fs and /run/rudolf moved
awk '/^for g in protected_hardlinks:1 /{p=1} p{print} p&&/^done$/{exit}' "$INIT" | sed -e "s#/proc/sys/fs/#$W/fs/#g" -e "s#/run/rudolf/#$W/run/#g" > $W/blk.sh
ok '1. rudolf-init has the block' $([ -s $W/blk.sh ]; echo $?)
ok '2. ...before anything else is started (right after /run and /tmp are made, before the first program it starts)' \
  $(awk '/^for g in protected_hardlinks:1 /{print NR; exit}' "$INIT" | { read n; f=$(grep -n '&$\|^/usr/lib/rudolf/\|modprobe\|rudolfd' "$INIT" | head -1 | cut -d: -f1); [ -n "$n" ] && [ "$n" -lt "$f" ]; echo $?; })
mkdir -p $W/fs $W/run; for g in protected_hardlinks protected_symlinks protected_fifos protected_regular; do echo 0 > $W/fs/$g; done
sh $W/blk.sh
ok '3. all four set to 1 (the values most distributions use)' $(for g in protected_hardlinks protected_symlinks protected_fifos protected_regular; do [ "$(cat $W/fs/$g)" = 1 ] || exit 1; done; [ ! -s $W/run/repairs ]; echo $?)
rm -f $W/fs/protected_fifos; mkdir $W/fs/protected_fifos; : > $W/run/repairs; sh $W/blk.sh 2>/dev/null
ok '4. one the kernel refuses: said in System health (repairs), the others still set' $(grep -q 'link guard: fs.protected_fifos could not be set' $W/run/repairs && [ "$(cat $W/fs/protected_regular)" = 1 ]; echo $?) "$(cat $W/run/repairs)"
# root's scripts: no fixed name in /tmp written to (a link put there first would be followed by root)
B=$(grep -n '[>] *"*/tmp/[A-Za-z]\|2>/tmp/\|/tmp/[a-z_-]*\.\$\$' "$L"/*.sh "$L"/* $TOP/sys/root/sbin/* 2>/dev/null | grep -v '/tmp/\.X11-unix\|mktemp' | sort -u)
ok '5. no root script writes to a fixed or guessable name in /tmp' $([ -z "$B" ]; echo $?) "$B"
ok '6. the places that did now use their own names (mktemp)' $(grep -q '_ie=$(mktemp)' $L/install.sh && [ "$(grep -c '_oe=$(mktemp)' $L/oscopy.sh)" = 2 ] && grep -q '^L=$(mktemp)' $L/joinparts.sh; echo $?)
for f in install.sh oscopy.sh joinparts.sh; do sh -n $L/$f || exit 1; done; sh -n "$INIT"; ok '7. the scripts parse' $?
# the self-test's check (its host test, selftest_t.sh 29-30, runs it with stand-ins)
ok '8. the self-test checks all four' $(for g in protected_hardlinks protected_symlinks protected_fifos protected_regular; do grep -q "$g" $L/selftest || exit 1; done; echo 0)
echo "$P/$((P+F)) passed"; [ $F = 0 ]
