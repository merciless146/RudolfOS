#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 22, item 4; the owner, 2026-12-03: a Linux app's Save showed GTK's own dialog on Debian's folders):
# Linux apps' file dialogs ask the desktop through rudolf-portal, which draws Rudolf OS's own. With this tree's rudolf-portal on a
# private session bus and a virtual screen; the desktop's part played as rudolfd does it (an answer in resp/ID.json, the request
# removed):
#   1. FileChooser's version: 4 for a Linux app (Chromium and Electron ask the portal only then); 3, as before, for the desktop's
#      own browser (RUDOLF_PORTAL_DESKTOP_EXE: gdbus stands in for it), whose dialogs stay as they were
#   2. an Electron app (Electron 33.2.1 then, 45.7.0 as the Claude app is built on 2026-12-13; ELECTRON=path, else skipped): its
#      Save asks the desktop (the name it suggests); answered: the app gets the path. Its Open too, and a page's file input (2e)
#   3. a GTK 3 app (GtkFileChooserNative) with rudolf-debian's environment (GTK_USE_PORTAL=1): asked; answered: it gets the file;
#      Cancel: nothing, and the app goes on (GTK 3 read a cancelled answer's file list unchecked: rudolf-portal now always sends one)
#   4. a GTK 4 app with GDK_DEBUG=portals (where GTK 4's headers are: else skipped)
#   5. rudolf-debian gives every Debian program but root's GTK_USE_PORTAL, GDK_DEBUG=portals and Qt's portal theme
# Runs in a private mount namespace (/run/rudolf a tmpfs of its own: rudolf-portal's folder is fixed); stops only what it started.
# Needs root, gcc, GLib's, GTK 3's and OpenSSL's headers, dbus-daemon, Xvfb.   sh debportal163_t.sh
HERE=$(cd "$(dirname "$0")" && pwd)
if [ "$DEBPORTAL_NS" != 1 ]; then
	[ "$(id -u)" = 0 ] || { echo "SKIP: needs root (a private /run/rudolf)"; exit 0; }
	for c in dbus-daemon unshare Xvfb gdbus; do command -v $c >/dev/null || { echo "SKIP: needs $c"; exit 0; }; done
	exec env DEBPORTAL_NS=1 unshare -m --propagation private sh "$0" "$@"
fi
mkdir -p /run/rudolf && mount -t tmpfs -o mode=755 none /run/rudolf || { echo "FAIL: no private /run/rudolf"; exit 1; }
mkdir -p /run/rudolf/portal/req /run/rudolf/portal/resp
T=$(mktemp -d /tmp/debportal163.XXXXXX); PIDS=""
trap 'for p in $PIDS; do kill $p 2>/dev/null; done; rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; timeout 0.1 tail -f /dev/null; i=$((i+1)); done; return 1; }
gcc -O2 -w -I$HERE/../../sys -o $T/rp $HERE/../../sys/rudolf-portal.c $(pkg-config --cflags --libs gio-2.0 gio-unix-2.0) -lcrypto || { echo "FAIL build rudolf-portal"; exit 1; }
gcc -O2 -w -o $T/gc3 $HERE/../gtkchooser.c $(pkg-config --cflags --libs gtk+-3.0) || { echo "FAIL build the GTK 3 app"; exit 1; }
G4=; pkg-config --exists gtk4 && gcc -O2 -w -DGTK4 -o $T/gc4 $HERE/../gtkchooser.c $(pkg-config --cflags --libs gtk4) && G4=$T/gc4
mkdir -m 700 $T/rt; mkdir -p $T/home/Pictures; echo picture > $T/home/Pictures/cat.png
export HOME=$T/home XDG_RUNTIME_DIR=$T/rt DBUS_SESSION_BUS_ADDRESS=unix:path=$T/rt/bus DISPLAY=${DEBPORTAL_DSP:-:93} NO_AT_BRIDGE=1
Xvfb $DISPLAY -screen 0 1024x768x24 -nolisten tcp >/dev/null 2>&1 & PIDS="$PIDS $!"
dbus-daemon --session --fork --nopidfile --print-pid --address=$DBUS_SESSION_BUS_ADDRESS > $T/dpid; PIDS="$PIDS $(cat $T/dpid)"
RUDOLF_PORTAL_DESKTOP_EXE=$(readlink -f "$(command -v gdbus)") $T/rp > $T/rp.log 2>&1 & RPP=$!; PIDS="$PIDS $RPP"
w8 'grep -q ready $T/rp.log' 50
R=/run/rudolf/portal
reqs() { ls $R/req 2>/dev/null | grep '\.json$' | sed 's/\.json$//'; }
answer() { timeout 0.5 tail -f /dev/null; printf '%s' "$2" > $R/resp/$1.json.t && mv $R/resp/$1.json.t $R/resp/$1.json && rm -f $R/req/$1.json; }
U="file://$T/home/Pictures/cat.png"
# ---- 1. the version each is told
v=$(gdbus call --session -d org.freedesktop.portal.Desktop -o /org/freedesktop/portal/desktop -m org.freedesktop.DBus.Properties.Get org.freedesktop.portal.FileChooser version 2>&1)
ok "1a. the desktop's own browser is told FileChooser version 3, as before (its dialogs unchanged)" "$(echo "$v" | grep -q 'uint32 3' && echo 1)" "$v"
v=$(dbus-send --session --print-reply --dest=org.freedesktop.portal.Desktop /org/freedesktop/portal/desktop org.freedesktop.DBus.Properties.Get string:org.freedesktop.portal.FileChooser string:version 2>&1)
ok "1b. a Linux app is told version 4 (Chromium and Electron ask the portal only then)" "$(echo "$v" | grep -q 'uint32 4' && echo 1)" "$v"
# ---- 2. an Electron app
if [ -n "$ELECTRON" ] && [ -x "$ELECTRON" ]; then
	mkdir $T/el; printf '{"name":"t","main":"main.js"}' > $T/el/package.json
	cat > $T/el/main.js <<'J'
const {app, dialog, BrowserWindow} = require('electron');
app.whenReady().then(async () => { const w = new BrowserWindow({width: 300, height: 200, show: true});
  const r = process.env.EL_OPEN ? await dialog.showOpenDialog(w, {properties: ['openFile']}) : await dialog.showSaveDialog(w, {defaultPath: 'picture.png'});
  console.log('RESULT ' + JSON.stringify(r)); app.exit(0) });
J
	for mode in save open; do
		rm -f $T/el.out; : > $T/el.out
		( [ $mode = open ] && export EL_OPEN=1; exec timeout 60 "$ELECTRON" --no-sandbox $T/el > $T/el.out 2>&1 ) & A=$!; PIDS="$PIDS $A"
		w8 '[ -n "$(reqs)" ]' 300; id=$(reqs | head -1); q=$(cat $R/req/$id.json 2>/dev/null)
		if [ $mode = save ]; then
			ok "2a. an Electron app's Save asks the desktop (Rudolf OS's dialog), with the name it suggests" "$(echo "$q" | grep -q '"kind":"save"' && echo "$q" | grep -q '"name":"picture.png"' && echo 1)" "$q / $(grep -v 'ERROR\|dbus\|pw\.conf' $T/el.out | tail -5)"
			answer $id "{\"response\":0,\"uris\":[\"file://$T/home/Pictures/new.png\"]}"
			w8 'grep -q "^RESULT" $T/el.out' 100
			ok "2b. ...answered: the app saves where the person chose" "$(grep '^RESULT' $T/el.out | grep -q "\"filePath\":\"$T/home/Pictures/new.png\"" && echo 1)" "$(grep RESULT $T/el.out)"
		else
			ok "2c. its Open asks the desktop too" "$(echo "$q" | grep -q '"kind":"open"' && echo 1)" "$q"
			answer $id "{\"response\":0,\"uris\":[\"$U\"]}"; w8 'grep -q "^RESULT" $T/el.out' 100
			ok "2d. ...answered: the app opens the file chosen" "$(grep '^RESULT' $T/el.out | grep -q "\"filePaths\":\[\"$T/home/Pictures/cat.png\"\]" && echo 1)" "$(grep RESULT $T/el.out)"
		fi
		wait $A 2>/dev/null
	done
	# (1.6.4, the owner's 2026-12-13 photos: the Claude app's upload button, a web page's <input type=file>, showed GTK's dialog
	#  with Electron 45.7) a page's file input, and an app started before the desktop's portal is up
	cat > $T/el/input.js <<'J'
const {app, BrowserWindow} = require('electron');
app.whenReady().then(async () => {
  if (process.env.EL_WAIT) await new Promise(r => setTimeout(r, +process.env.EL_WAIT));
  const w = new BrowserWindow({width: 300, height: 200, show: true});
  await w.loadURL('data:text/html,<input type=file id=f ' + (process.env.EL_ACCEPT || '') + '><script>f.onchange=()=>document.title="GOT "+(f.files[0]?f.files[0].name:"none");f.oncancel=()=>document.title="GOT none"</script>');
  if (process.env.EL_API) { const {dialog} = require('electron'); const r = await dialog.showOpenDialog(w, {properties: ['openFile']}); console.log('RESULT ' + JSON.stringify(r)); app.exit(0); return; }
  w.webContents.executeJavaScript("document.getElementById('f').click()", true);
  const t0 = Date.now(); while (Date.now() - t0 < 50000) { const t = w.getTitle(); if (t.startsWith('GOT')) { console.log('RESULT ' + t); break; } await new Promise(r => setTimeout(r, 200)); }
  app.exit(0) });
J
	elrun() { : > $T/el.out; ( export $1 EL_Z=1; exec timeout 70 "$ELECTRON" --no-sandbox $T/el/input.js > $T/el.out 2>&1 ) & A=$!; PIDS="$PIDS $A"; }
	elq() { w8 '[ -n "$(reqs)" ]' 200; id=$(reqs | head -1); Q=$(cat $R/req/$id.json 2>/dev/null)
		[ -n "$id" ] && answer $id "{\"response\":0,\"uris\":[\"$U\"]}"; w8 'grep -q "^RESULT" $T/el.out' 100; wait $A 2>/dev/null; RES=$(grep '^RESULT' $T/el.out); }
	elrun EL_X=1; elq
	ok "2e0. a web page's file input in an Electron app (the Claude app's upload) asks the desktop, and gets the file" "$(echo "$Q" | grep -q '"kind":"open"' && [ "$RES" = "RESULT GOT cat.png" ] && echo 1)" "$Q / $RES / $(grep -v 'ERROR:\|dbus' $T/el.out | tail -5)"
	elrun "XDG_CURRENT_DESKTOP=Rudolf:GNOME XDG_SESSION_TYPE=x11 GTK_USE_PORTAL=1 GDK_DEBUG=portals QT_QPA_PLATFORMTHEME=xdgdesktopportal CHROME_DESKTOP=com.anthropic.Claude.desktop"; elq
	ok "2e1. ...with the environment rudolf-debian gives an account's app (XDG_CURRENT_DESKTOP=Rudolf:GNOME, as the Claude app had)" "$(echo "$Q" | grep -q '"kind":"open"' && [ "$RES" = "RESULT GOT cat.png" ] && echo 1)" "$Q / $RES / $(grep -v 'ERROR:\\|dbus' $T/el.out | tail -5)"
	elrun "XDG_CURRENT_DESKTOP=Rudolf:GNOME EL_API=1"; elq
	ok "2e2. ...and the app's own Open with it" "$(echo "$Q" | grep -q '"kind":"open"' && echo "$RES" | grep -q cat.png && echo 1)" "$Q / $RES"
	elrun "EL_ACCEPT=multiple%20accept=%22image/*,.pdf,.txt,.csv,.md,application/pdf,text/plain,.docx%22"; elq
	ok "2e3. ...a file input with multiple and accept (image/*, .pdf, text: as claude.ai's upload has)" "$(echo "$Q" | grep -q '"kind":"open"' && [ "$RES" = "RESULT GOT cat.png" ] && echo 1)" "$Q / $RES / $(grep -v 'ERROR:\\|dbus' $T/el.out | tail -5)"
else echo "SKIP 2. no Electron (ELECTRON=path to it)"; fi
# ---- 3. a GTK 3 app with rudolf-debian's environment
gtk() { # gtk BIN MODE ENV: the app's question answered with ANSWER
	: > $T/g.out; ( env $3 $1 $2 > $T/g.out 2>$T/g.err ) & A=$!; PIDS="$PIDS $A"
	w8 '[ -n "$(reqs)" ]' 150; id=$(reqs | head -1); Q=$(cat $R/req/$id.json 2>/dev/null)
	[ -n "$id" ] && answer $id "$4"; w8 'grep -q "^RESULT" $T/g.out' 100; wait $A 2>/dev/null; RES=$(grep '^RESULT' $T/g.out); }
gtk $T/gc3 open "GTK_USE_PORTAL=1" "{\"response\":0,\"uris\":[\"$U\"]}"
ok "3a. a GTK 3 app's Open (GtkFileChooserNative, GTK_USE_PORTAL=1) asks the desktop" "$(echo "$Q" | grep -q '"kind":"open"' && echo 1)" "$Q / $(tail -3 $T/g.err)"
ok "3b. ...answered: it gets the file" "$([ "$RES" = "RESULT $T/home/Pictures/cat.png" ] && echo 1)" "$RES"
gtk $T/gc3 save "GTK_USE_PORTAL=1" '{"response":1}'
ok "3c. its Save asks with the name it suggests; Cancel: nothing (and the app goes on: GTK 3 crashed when a cancelled answer had no file list)" "$(echo "$Q" | grep -q '"kind":"save"' && echo "$Q" | grep -q '"name":"picture.png"' && [ "$RES" = "RESULT none" ] && echo 1)" "$Q / $RES / $(cat $T/g.out) / $(tail -5 $T/g.err)"
gtk $T/gc3 save "GTK_USE_PORTAL=1" "{\"response\":0,\"uris\":[\"file://$T/home/Pictures/new.png\"]}"
ok "3d. ...a Save answered: it saves where the person chose" "$([ "$RES" = "RESULT $T/home/Pictures/new.png" ] && echo 1)" "$RES / $(tail -3 $T/g.err)"
# ---- 4. GTK 4
if [ -n "$G4" ]; then
	gtk $G4 open "GDK_DEBUG=portals" "{\"response\":0,\"uris\":[\"$U\"]}"
	ok "4. a GTK 4 app with GDK_DEBUG=portals asks the desktop, and gets the file" "$(echo "$Q" | grep -q '"kind":"open"' && [ "$RES" = "RESULT $T/home/Pictures/cat.png" ] && echo 1)" "$Q / $RES / $(tail -3 $T/g.err)"
else echo "SKIP 4. no GTK 4 headers"; fi
# ---- 5. rudolf-debian's environment
D=$HERE/../../sys/rudolf-debian.c
ok "5. rudolf-debian gives every Debian program but root's GTK_USE_PORTAL=1, GDK_DEBUG=portals and Qt's portal theme" "$(grep -q 'if (!root) { setenv("GTK_USE_PORTAL", "1", 1); setenv("GDK_DEBUG", "portals", 1); setenv("QT_QPA_PLATFORMTHEME", "xdgdesktopportal", 1); }' $D && echo 1)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
