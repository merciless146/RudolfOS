#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 4, step 3; found by fde164_q.py's first run): free space read from df on an encrypted drive.
# BusyBox's df, the system's, prints a file system whose name is longer than 20 characters on a line of its own and its
# numbers on the next, so `df -k DIR | awk 'NR==2 {print $4}'` read nothing for /dev/mapper/rudolfdata (the running
# system's RUDOLFDATA on an encrypted install) and /dev/mapper/rdnew-nvme0n1p3 (the installer's): Install here with
# encryption stopped at "Not enough room for Rudolf OS" on a 12 GB drive. `df -P` never splits a line (POSIX output).
#   1. BusyBox's df -k splits the line for such a name (the failure, shown) and df -Pk does not (a tmpfs mounted under that name,
#      in a mount namespace of its own); GNU df -Pk the same;
#   2. no script of the system's (/usr/lib/rudolf, the start-up) reads df's numbers by line without -P.
# Needs root (a mount namespace: unshare) and a busybox.   sh dfwrap164_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
BB=$(command -v busybox)
if [ "$(id -u)" = 0 ] && command -v unshare >/dev/null && [ -n "$BB" ]; then
	T=$(mktemp -d /tmp/dfw164.XXXXXX)
	r=$(unshare -m --propagation private sh -c "mount -t tmpfs -o size=64m /dev/mapper/rdnew-nvme0n1p3 $T && echo \"k=[\$($BB df -k $T | awk 'NR==2 {print \$4}')] pk=[\$($BB df -Pk $T | awk 'NR==2 {print \$4}')] gnu=[\$(df -Pk $T | awk 'NR==2 {print \$4}')] name=\$($BB df -Pk $T | awk 'NR==2 {print \$1}')\"" 2>&1)
	rmdir $T
	ok "1. BusyBox's df -k reads no free space on the second line for /dev/mapper/rdnew-nvme0n1p3 (its line split); df -Pk (BusyBox's and GNU's) reads it" "$(echo "$r" | grep -qE '^k=\[\] pk=\[[0-9]+\] gnu=\[[0-9]+\] name=/dev/mapper/rdnew-nvme0n1p3$' && echo 1)" "$r"
else echo "(1 skipped: needs root, unshare and a busybox)"; fi
b=$(grep -nE '\bdf -[a-zA-Z]*k[a-zA-Z]* [^|]*\| *(awk|tail|head|sed)' $ISO/sys/root/usr/lib/rudolf/* $ISO/sys/root/usr/bin/* 2>/dev/null | grep -vE '\bdf -[a-zA-Z]*P')
ok "2. no system script reads df's numbers by line without -P" "$([ -z "$b" ] && echo 1)" "$b"
echo "$((N-F))/$N passed"; [ $F = 0 ]
