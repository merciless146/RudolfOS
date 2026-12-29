#!/bin/sh
# udhcpc event script for Rudolf OS
#
# 1.5.9 (found on the Vivobook, 2026-11-14): a cable or a USB tethering link wins over Wi-Fi only once it reaches the
# internet. A MiFi without a data plan, plugged in by USB, handed out 192.168.1.55 on the same network as the Wi-Fi
# (192.168.1.0/24, gateway 192.168.1.1) and took the default route (metric 100 against Wi-Fi's 600): everything went
# to the MiFi and nothing came back. Now, while another connection carries the default route, a new wired one is
# added behind it (metric 900) and tried (a ping through it); it takes over (metric 100, its DNS) only when the
# internet answers through it, and is tried again every 30 s until it does or goes (RUN/nointernet/IF while it has
# none: Settings and the network menu say "No internet"). Alone, it is used at once, as before.
# The DNS servers of each connection are kept in RUN/dns/IF; /etc/resolv.conf is the one of the connection that
# carries the default route.
#
# 1.6.5 (docs/plan-1.6.5.md Part 20): what a network says of itself is not believed further than it must be.
#   - A wired connection on trial (another one is in use and the internet has not answered through this one) carries nothing but
#     that trial: its address alone is on it (/32), its gateway only in a default route behind the other's (metric 900,
#     "onlink"), which is used by what is bound to the adapter (the ping), and IPv6 is off on it. Before, its network had a
#     route too, and a narrower network always wins over the default route: an adapter that said "128.0.0.0/1 is here" took
#     half of the internet. One whose address is the other connection's gateway is not used at all.
#   - A network as wide as no local one is (public: wider than /16; private: wider than its own block) is taken as its
#     gateway alone: everything goes by the default route, which the rules here decide.
#   - A wired connection without internet reaches its own devices (a printer's or a storage box's cable) once an
#     administrator allows it: netplug's "local" (File Explorer's sidebar, the adapter's details).
# test hooks (qt/host/netroute59_t.sh): RUDOLF_RUN, RUDOLF_RESOLV, RUDOLF_NETCHECK_EVERY (seconds)
RUN=${RUDOLF_RUN:-/run/rudolf}; RESOLV=${RUDOLF_RESOLV:-/etc/resolv.conf}; EVERY=${RUDOLF_NETCHECK_EVERY:-30}
umask 022; mkdir -p "$RUN/dns" "$RUN/nointernet" 2>/dev/null; chmod 755 "$RUN/dns" "$RUN/nointernet" 2>/dev/null

# the interface that carries the default route (the lowest metric)
best() { ip route 2>/dev/null | awk '/^default/{d="";m=0;for(i=1;i<NF;i++){if($i=="dev")d=$(i+1);if($i=="metric")m=$(i+1)}if(d!="")print m+0, d}' | sort -n | head -1 | cut -d' ' -f2; }
# /etc/resolv.conf from the connection that carries the default route (1.6.2 Part 33: while a VPN is on, its own
# name servers, RUN/dns-vpn: the VPN helper's, so a new address on the Wi-Fi never puts the network's back)
resolv() { [ -s "$RUN/dns-vpn" ] && { cat "$RUN/dns-vpn" > "$RESOLV" 2>/dev/null; return 0; }; b=$(best); [ -n "$b" ] && [ -f "$RUN/dns/$b" ] && cat "$RUN/dns/$b" > "$RESOLV" 2>/dev/null; true; }
# does the internet answer through this interface (and only through it)?
NP=${RUDOLF_NETPLUG:-/usr/lib/rudolf/netplug}; V6=${RUDOLF_PROCNET:-/proc/sys/net}/ipv6/conf; TRIAL=$RUN/nettrial
# this address's widest believable network, in bits
widest() { case "$1" in 10.*) echo 8;; 172.1[6-9].*|172.2[0-9].*|172.3[01].*) echo 12;; 100.6[4-9].*|100.[7-9][0-9].*|100.1[01][0-9].*|100.12[0-7].*) echo 10;; *) echo 16;; esac; }
# the address and its network in the main table (too wide: the address and the gateway)
address() {
	m=$bits; [ "$narrow" ] && m=32
	if ! ip -4 -o addr show dev "$interface" | grep -q " inet $ip/$m "; then
		ip addr flush dev "$interface"
		if [ "$m" = 32 ]; then ip addr add "$ip/32" dev "$interface"; else ip addr add "$ip/$m" ${broadcast:+broadcast $broadcast} dev "$interface"; fi
	fi
}
v6() { [ -w "$V6/$interface/disable_ipv6" ] && echo "$1" > "$V6/$interface/disable_ipv6"; true; }
# (RUN/nettrial/IF while it is on trial)
trial_end() { [ -e "$TRIAL/$interface" ] || return 0; rm -f "${TRIAL:?}/${interface:?}"; v6 0; }
trial() { v6 1; ip route del default dev "$interface" 2>/dev/null; ip addr flush dev "$interface"; ip addr add "$ip/32" dev "$interface"; mkdir -p "$TRIAL"; : > "$TRIAL/$interface"; route 900 onlink; }
take() { trial_end; address; route "$1" ${narrow:+onlink}; }   # (in use: metric $1)
online() { ping -c1 -W3 -I "$1" 1.1.1.1 >/dev/null 2>&1 || ping -c1 -W3 -I "$1" 8.8.8.8 >/dev/null 2>&1; }
# another connection's default route
others() { ip route 2>/dev/null | awk -v me="$1" '/^default/{for(i=1;i<NF;i++)if($i=="dev"&&$(i+1)!=me){print;exit}}'; }
stopcheck() { p=$(cat "$RUN/nointernet/$1.pid" 2>/dev/null); [ -n "$p" ] && kill "$p" 2>/dev/null; rm -f "$RUN/nointernet/$1.pid" "$RUN/nointernet/$1"; }
route() { ip route del default dev "$interface" 2>/dev/null; for r in $router; do ip route add default via "$r" dev "$interface" metric "$1" $2 && break; done; }

case "$1" in
	deconfig)
		stopcheck "$interface"; trial_end
		# (1.6.5: IPv6 comes without a lease: off from the start while another connection is in use, on again once this one is)
		if [ ! -e "/sys/class/net/$interface/wireless" ] && [ -z "$RUDOLF_TEST_WIFI" ] && [ ! -e "$RUN/cellular/$interface" ] && [ -n "$(others "$interface")" ]; then v6 1; mkdir -p "$TRIAL"; : > "$TRIAL/$interface"; fi
		ip addr flush dev "$interface"; ip link set "$interface" up
		rm -f "${RUN:?}/dns/$interface"; resolv ;;
	bound|renew)
		bits=${mask:-24}; narrow=; [ "$bits" -ge "$(widest "$ip")" ] 2>/dev/null || narrow=1
		{ for d in $dns; do echo "nameserver $d"; done; [ -n "$domain" ] && echo "search $domain"; } > "$RUN/dns/$interface"
		# 1.5.6: the same address again (a renewal, or the Wi-Fi back on the same network) is kept as it is, so open
		# connections go on; another address replaces it (address)
		if [ -e "/sys/class/net/$interface/wireless" ] || [ -n "$RUDOLF_TEST_WIFI" ]; then take 600
		# 1.6.0 (Part 3): a cellular modem's interface that takes DHCP (/usr/lib/rudolf/modem): behind Wi-Fi
		elif [ -e "$RUN/cellular/$interface" ]; then take 700
		# a renewal of a wired connection already in use (or still being tried, with the same address) keeps its place
		elif [ "$1" = renew ] && ip route 2>/dev/null | grep -q "^default .*dev $interface .*metric 100"; then address
		elif [ "$1" = renew ] && [ -e "$TRIAL/$interface" ] && ip -4 -o addr show dev "$interface" | grep -q " inet $ip/32 "; then :
		elif [ -z "$(others "$interface")" ]; then stopcheck "$interface"; take 100
		else
			# another connection is in use: this one is tried first
			stopcheck "$interface"
			if ip route 2>/dev/null | grep -v " dev $interface " | grep -qF " via $ip "; then : > "$RUN/nointernet/$interface"; ip addr flush dev "$interface"; exit 0; fi
			if "$NP" localok "$interface" 2>/dev/null; then take 900; else trial; fi
			if [ -n "$router" ] && online "$interface"; then take 100
			else
				: > "$RUN/nointernet/$interface"
				( while sleep "$EVERY"; do
					ip -4 -o addr show dev "$interface" 2>/dev/null | grep -q " inet $ip/" || break
					# (the internet answers, or there is no other connection left: used)
					if [ -z "$(others "$interface")" ] || { [ -n "$router" ] && online "$interface"; }; then take 100; rm -f "${RUN:?}/nointernet/$interface"; resolv; break; fi
				done; rm -f "${RUN:?}/nointernet/$interface.pid" ) >/dev/null 2>&1 &
				echo $! > "$RUN/nointernet/$interface.pid"
			fi
		fi
		resolv
		# 1.5.8: a network that says it is metered (Android's hotspots: ANDROID_METERED in option 43): netplug
		M=${RUDOLF_RUN:-/run/rudolf}/metered; mkdir -p "$M" 2>/dev/null
		case "$opt43" in *414e44524f49445f4d455445524544*|*ANDROID_METERED*) : > "$M/$interface";; *) rm -f "$M/$interface";; esac ;;
esac
exit 0
