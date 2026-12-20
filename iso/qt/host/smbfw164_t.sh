#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 23; the owner, 2026-12-20: "only these computers" added to the options): the firewall's smb
# chain with real packets on a veth pair. Any computer on the network (no list); only the hardware addresses listed (another
# address refused); none (nobody); off (nobody); kept across a firewall restart; a malformed list refused. Needs root, nft, ip,
# nsenter, python3.
#   sh smbfw164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in nft ip nsenter python3 unshare; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
[ -z "$SMBFW_INNER" ] && exec env SMBFW_INNER=1 unshare -n -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); FW=$HERE/../../sys/root/usr/lib/rudolf/firewall
mount -t tmpfs none /run; mkdir -p /run/rudolf
N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $3}"; F=$((F+1)); fi; }
w() { timeout "$1" tail -f /dev/null; }
ip link set lo up
unshare -n timeout 120 tail -f /dev/null & HP=$!; w 0.3
ip link add veth0 type veth peer name veth1 && ip link set veth1 netns $HP || { echo "SKIP: no veth"; exit 0; }
ip addr add 192.168.78.1/24 dev veth0; ip link set veth0 up
nsenter -t $HP -n sh -c 'ip link set lo up; ip link set veth1 address 02:00:00:00:00:aa; ip addr add 192.168.78.2/24 dev veth1; ip link set veth1 up'
w 1
python3 -c "
import socket
s=socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); s.bind(('0.0.0.0',445)); s.listen(16)
while True:
  c,_=s.accept(); c.close()" & SP=$!
sh $FW start >/dev/null 2>&1
can() { nsenter -t $HP -n python3 -c "
import socket,sys
s=socket.socket(); s.settimeout(1.5)
try: s.connect(('192.168.78.1',445)); print(1)
except Exception: print(0)"; }
mac() { nsenter -t $HP -n sh -c "ip link set veth1 down; ip link set veth1 address $1; ip link set veth1 up"; w 1; }
ok "1. not sharing: port 445 closed" "$([ "$(can)" = 0 ] && echo 1)"
sh $FW smb on veth0; ok "2. sharing, any computer: open" "$(can)"
sh $FW smb on veth0 02:00:00:00:00:aa,02:00:00:00:00:bb; ok "3. only these computers, this one listed: open" "$(can)" "$(nft list chain inet rudolf smb | grep 445)"
mac 02:00:00:00:00:cc; ok "4. ...another hardware address: refused" "$([ "$(can)" = 0 ] && echo 1)"
mac 02:00:00:00:00:bb; ok "5. ...the second one listed: open" "$(can)"
sh $FW stop >/dev/null 2>&1; sh $FW start >/dev/null 2>&1; ok "6. a firewall restart keeps the list (the second still open)" "$(can)" "$(cat /run/rudolf/firewall-smb)"
mac 02:00:00:00:00:cc; ok "7. ...and another address still refused after it" "$([ "$(can)" = 0 ] && echo 1)"
sh $FW smb on veth0 none; mac 02:00:00:00:00:aa; ok "8. only these computers, none listed: refused" "$([ "$(can)" = 0 ] && echo 1)"
sh $FW smb on veth0 '02:00:00:00:00:aa } accept; add rule' 2>/dev/null; r=$?
sh $FW smb on veth0 02:00:00:00:00:AA 2>/dev/null; r2=$?
ok "9. a malformed list refused (usage, exit 2), upper case too; the rules unchanged (still nobody)" "$([ $r = 2 ] && [ $r2 = 2 ] && [ "$(can)" = 0 ] && echo 1)" "$r $r2"
sh $FW smb off; ok "10. off: closed" "$([ "$(can)" = 0 ] && echo 1)"
kill $SP $HP 2>/dev/null
echo "$((N-F))/$N passed"; [ $F = 0 ]
