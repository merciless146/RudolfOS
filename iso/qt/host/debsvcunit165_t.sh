#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 10, item 1): rudolf-svcunit.h, the reader of systemd's unit files for services inside Debian, built with
# AddressSanitizer and UBSan: fixed cases; calendar times and time spans compared with systemd's own systemd-analyze, where there is one;
# and broken copies of this computer's unit files (bytes changed, cut off, pieces put in), read whole.   sh debsvcunit165_t.sh [HOW-MANY]
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/debsvcunit165.XXXXXX); trap 'rm -rf "$T"' EXIT; N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
gcc -g -O1 -w -fsanitize=address,undefined -fno-sanitize-recover=all -o "$T/u" "$HERE/fixtures/svcunit.c" 2>"$T/e" || { head -20 "$T/e"; echo "FAIL build"; exit 1; }
export TZ=UTC; o=$("$T/u" checks 2>&1); ok "1. fixed cases: $(echo "$o" | tail -1)" "$(echo "$o" | tail -1 | awk -F/ '$1 == $2 && $1 > 40 {print 1}')" "$o"
if command -v systemd-analyze >/dev/null; then
	bad=; k=0
	for z in UTC America/New_York; do export TZ=$z; while IFS= read -r c; do
		for b in 1767225599 1772953200 1793514600 1709164800; do
			w=$(systemd-analyze calendar --base-time="@$b" "$c" 2>/dev/null | sed -n 's/^ *Next elapse: //p'); if [ -z "$w" ]; then w=bad; elif [ "$w" = never ]; then w=0; else w=$(date -d "$w" +%s); fi
			g=$("$T/u" cal "$c" $b 2>&1); k=$((k+1)); [ "$g" = "$w" ] || bad="$bad [$z '$c' after $b: $g, systemd $w]"; done
	done <<'C'
daily
weekly
monthly
quarterly
hourly
minutely
*-*-* 04:30:00
Mon..Fri *-*-* 09:00
Sat,Sun 10:05:30
Fri..Mon 12:00
Fri..Sun 12:00
*-*-31 00:00:00
*-02-29 12:00
2026-*-1,15 *:0/20
*:0/15
*-*-* *:*:0..59/7
Mon *-*-1..7 06:00
2026..2028/2-06-01
*-3,11-* 02:30
2020-01-01
Foo 10:00
*-13-01
25:00
*-*-* 10:61
10
C
	done; export TZ=UTC
	ok "2. calendar times as systemd works them out ($k compared, in two time zones, summer time's two days among them)" "$([ -z "$bad" ] && [ $k -gt 150 ] && echo 1)" "$bad"
	bad=; for s in 5 '5min 20s' 1h30min 100ms '2 days' 1w 1.5h 90s '1M' infinity 5x '' 3us; do w=$(systemd-analyze timespan "$s" 2>/dev/null | sed -n 's/^ *[^ ]*s: *//p'); [ -n "$w" ] || w=-1; [ "$w" = infinity ] || [ "$s" = infinity ] && w=9223372036854775807; g=$("$T/u" span "$s"); [ "$g" = "$w" ] || bad="$bad ['$s': $g, systemd $w]"; done
	ok "3. time spans as systemd reads them" "$([ -z "$bad" ] && echo 1)" "$bad"
else echo "NOT TRIED: no systemd-analyze here to compare with"; fi
printf '[Unit]\nAfter=a.service b.target\n[Service]\nType=notify\nEnvironment="A=b c" D=e\nExecStart=@/bin/sh sh -c "echo $$x ${A} %%i" ; /bin/b\nAmbientCapabilities=CAP_CHOWN\nReadWritePaths=-/a /b\n' > "$T/a"; printf '[Timer]\nOnCalendar=Mon..Fri *-*-1..7/2 0/3:*:30\nOnCalendar=daily UTC\nOnActiveSec=5min 3s\n' > "$T/b"
L=$(find /usr/lib/systemd/system -type f \( -name '*.service' -o -name '*.timer' \) 2>/dev/null | head -60); o=$("$T/u" fuzz 165 "${1:-60000}" "$T/a" "$T/b" $L 2>&1); r=$?
ok "4. broken files: $(echo "$o" | tail -1 | head -c 60) ($(echo "$L" | grep -c .) of this computer's and two of this test's), nothing read or written out of bounds" "$([ $r = 0 ] && echo 1)" "$(echo "$o" | head -c 900)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
