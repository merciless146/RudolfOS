#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 14, item 2): rudolf-portal marks a Linux app's urgent notification ("urgent":true), which
# game mode shows at once: libnotify's urgency 2 (critical) or category call.incoming, the portal's priority "urgent"; an
# ordinary one is not marked. On a private session bus. Writes /run/rudolf/portal/req, so it runs only as root and only where
# no portal folder exists already (a build machine or CI, never a running Rudolf OS). Needs gcc, GLib, dbus-run-session.
HERE=$(cd "$(dirname "$0")" && pwd); D=$HERE/../../sys
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root (the portal's own folder)"; exit 0; }
[ -e /run/rudolf/portal ] && { echo "SKIP: /run/rudolf/portal exists (a running Rudolf OS?)"; exit 0; }
T=$(mktemp -d /tmp/nurg163.XXXXXX); trap 'rm -rf $T /run/rudolf/portal; rmdir /run/rudolf 2>/dev/null' EXIT
gcc -O2 -w -o $T/portal $D/rudolf-portal.c $(pkg-config --cflags --libs gio-2.0 gio-unix-2.0) -lcrypto || { echo "FAIL build"; exit 1; }
mkdir -p /run/rudolf/portal/req
cat > $T/t.sh <<EOS
$T/portal 2>$T/p.log & P=\$!; i=0; until gdbus introspect --session -d org.freedesktop.Notifications -o /org/freedesktop/Notifications >/dev/null 2>&1 || [ \$i -ge 50 ]; do i=\$((i+1)); timeout 0.1 tail -f /dev/null; done
n() { gdbus call --session -d org.freedesktop.Notifications -o /org/freedesktop/Notifications -m org.freedesktop.Notifications.Notify app 0 '""' "\$1" b '[]' "\$2" 'int32 -1' >/dev/null; }
p() { gdbus call --session -d org.freedesktop.portal.Desktop -o /org/freedesktop/portal/desktop -m org.freedesktop.portal.Notification.AddNotification "\$1" "\$2" >/dev/null; }
n Plain '{}'; n Crit '{"urgency": <byte 2>}'; n Low '{"urgency": <byte 0>}'; n Call '{"category": <"call.incoming">}'
p a '{"title": <"PortUrg">, "priority": <"urgent">}'; p b '{"title": <"PortHigh">, "priority": <"high">}'; p c '{"title": <"PortAlarm">, "category": <"alarm.ringing">}'
timeout 0.5 tail -f /dev/null; kill \$P
EOS
timeout 60 dbus-run-session -- sh $T/t.sh
A=$(cat /run/rudolf/portal/req/* 2>/dev/null | sed 's/}{/}\n{/g')
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$A" | head -c 800)"; F=$((F+1)); fi; }
u() { echo "$A" | grep "\"title\":\"$1\"" | grep -q '"urgent":true' && echo 1 || echo 0; }
ok "1. libnotify, critical (urgency 2): urgent" $(u Crit)
ok "2. ...a call coming in (category call.incoming): urgent" $(u Call)
ok "3. ...ordinary, and low: not urgent" $( [ "$(u Plain)$(u Low)" = 00 ] && echo "$A" | grep -q '"title":"Plain"' && echo 1)
ok "4. the portal's priority urgent, and an alarm ringing: urgent" $( [ "$(u PortUrg)$(u PortAlarm)" = 11 ] && echo 1)
ok "5. ...priority high: not urgent" $( [ "$(u PortHigh)" = 0 ] && echo "$A" | grep -q PortHigh && echo 1)
echo "$((N-F))/$N passed"; [ $F = 0 ]
