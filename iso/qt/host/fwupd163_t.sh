#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 32, gap 4): device firmware, seen and not touched. The fwupd root helper
# (iso/sys/rudolf-fwupd.c) with a stand-in fwupdtool (its own JSON: a laptop with three devices, one with an update, one
# not supported) and rudolfd's request fw/list compiled from rudolfd.c itself (fixtures/fwapi.c), the helper run as
# rudolfd runs it without rudolf-rootd.
#   1. the helper: "fwupd list" runs fwupdtool only as get-devices --json and get-updates --json, with no capability, no
#      environment but its own folders, and nothing else; any other word (install, update, refresh, a device) refused
#      before fwupdtool runs; a fwupdtool that is not there, or answers no JSON, is said so
#   2. with the confinement switch on: Landlock lets fwupdtool write only its own folder, and connect nowhere
#   3. rudolfd: fw/list gives each device's name, vendor, version and whether it can be updated, the update's version,
#      vendor and its notes' first lines as plain text (markup taken out); nothing but GET; fwupdtool not run again
#      within 10 minutes (one answer kept), run again with ?fresh=1; two requests at once run it once; no helper: 503
#   4. off unless asked: nothing in rudolfd asks for the list but this request (never at start-up or idle), and
#      rudolf-rootd knows the helper with CAP_DAC_READ_SEARCH alone
# Needs root (the helper drops capabilities; rudolfd runs it as root), gcc.   sh fwupd163_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; T=$(mktemp -d /tmp/fwupd163.XXXXXX)
trap 'rm -rf $T' EXIT
N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 0 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $(printf '%s' "$3" | head -c 700)}"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) return 0;; *) return 1;; esac; }
mkdir -p $T/root $T/state $T/conf
# the stand-in fwupdtool: what it was asked (one line a run), its environment and its capabilities, then fwupd's JSON
cat > $T/fwupdtool <<EOF
#!/bin/sh
echo "\$*" >> $T/argv.log
env | sort > $T/env.\$1; grep CapEff /proc/self/status > $T/caps.\$1
[ -e $T/try-outside ] && { (echo x > $T/outside-written) 2>/dev/null; (echo x > "\$STATE_DIRECTORY/inside-written") 2>/dev/null; }
[ -e $T/slow ] && timeout 3 tail -f /dev/null
case "\$(cat $T/mode 2>/dev/null)" in garbage) echo "not json at all"; exit 1;; esac
case "\$1" in
get-devices) cat <<'J'
{"Devices":[
 {"Name":"System Firmware","DeviceId":"aaa111","Vendor":"ASUSTeK COMPUTER INC.","Version":"1.0.3","Flags":["internal","updatable","require-ac"]},
 {"Name":"Samsung SSD 980 500GB","DeviceId":"bbb222","Vendor":"Samsung","Version":"2B4QFXO7","Flags":["internal","updatable"]},
 {"Name":"Integrated Webcam","DeviceId":"ccc333","Vendor":"Chicony","Version":"0.05","Flags":["internal"]},
 {"DeviceId":"ddd444","Version":"9"}
]}
J
;;
get-updates) cat <<'J'
{"Devices":[{"Name":"System Firmware","DeviceId":"aaa111","Version":"1.0.3","Releases":[
 {"Version":"1.0.7","Vendor":"ASUSTeK","Summary":"Firmware for the Vivobook","Description":"<p>Fixes <b>battery</b> charging.</p><ul><li>Second line</li></ul>"},
 {"Version":"1.0.5","Vendor":"ASUSTeK","Summary":"older"}]}]}
J
;;
*) echo "{\"Devices\":[]}" ;;
esac
EOF
chmod 755 $T/fwupdtool
gcc -O2 -Wall -Werror -DFW_TOOL="\"$T/fwupdtool\"" -DFW_STATE="\"$T/state\"" -o $T/root/fwupd $SYS/rudolf-fwupd.c 2>$T/cc || { cat $T/cc; echo "FAIL build the helper"; exit 1; }
gcc -O2 -w -DFW_TOOL="\"$T/fwupdtool\"" -DFW_STATE="\"$T/state\"" -DRUDOLFD_CONFINE='"on"' -o $T/fwupd-on $SYS/rudolf-fwupd.c 2>$T/cc || { cat $T/cc; echo "FAIL build the helper (confinement on)"; exit 1; }
gcc -O2 -D_FORTIFY_SOURCE=2 -fstack-protector-strong -Wall -Werror -o $T/fwupd-release $SYS/rudolf-fwupd.c 2>$T/cc || { cat $T/cc; echo "FAIL build the helper (as the release builds it)"; exit 1; }
# (1.6.3 Part 32: "no fwupdtool on the computer" as a helper built without the two places fwupdtool is installed in:
#  the computer this check runs on HAS fwupdtool, so moving the stand-in away was never enough)
gcc -O2 -Wall -Werror -DFW_NO_SYS_TOOLS -DFW_TOOL="\"$T/fwupdtool.away\"" -DFW_STATE="\"$T/state\"" -o $T/fwupd-notool $SYS/rudolf-fwupd.c 2>$T/cc || { cat $T/cc; echo "FAIL build the helper (no fwupdtool)"; exit 1; }
gcc -O1 -w -DRD_ROOT_DIR="\"$T/root\"" -o $T/api $HERE/fixtures/fwapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build rudolfd"; exit 1; }

# ---- 1. the helper
o=$(env FOO=from-the-caller $T/root/fwupd list); rc=$?
ok "1. fwupd list: fwupdtool's devices and updates, as JSON" $([ $rc = 0 ] && has "$o" '"tool":true' && has "$o" '"Name":"System Firmware"' && has "$o" '"Version":"1.0.7"'; echo $?) "$o"
ok "1. ...fwupdtool asked get-devices --json and get-updates --json, nothing else" $([ "$(cat $T/argv.log)" = "get-devices --json
get-updates --json" ]; echo $?) "$(cat $T/argv.log)"
ok "1. ...with no capability (dropped before it runs)" $(grep -q 'CapEff:[[:space:]]*0000000000000000' $T/caps.get-devices; echo $?) "$(cat $T/caps.get-devices)"
ok "1. ...and no environment but its own folders (nothing of the caller's)" $(! grep -q FOO $T/env.get-devices && grep -q "^STATE_DIRECTORY=$T/state$" $T/env.get-devices && grep -q "^CACHE_DIRECTORY=$T/state/cache$" $T/env.get-devices; echo $?) "$(cat $T/env.get-devices)"
: > $T/argv.log
for a in "install /tmp/x.cab" "update" "refresh" "list --force" "get-devices" "activate aaa111" ""; do
	$T/root/fwupd $a >/dev/null 2>&1; rc=$?
	ok "1. \"fwupd ${a:-(nothing)}\" refused, and fwupdtool not run" $([ $rc = 2 ] && [ ! -s $T/argv.log ]; echo $?) "rc=$rc $(cat $T/argv.log)"
done
echo garbage > $T/mode; o=$($T/root/fwupd list)
ok "1. fwupdtool answering something that is not JSON: not passed on, and said" $(has "$o" '"devices":null' && has "$o" 'could not list'; echo $?) "$o"
rm -f $T/mode; o=$($T/fwupd-notool list)
ok "1. no fwupdtool on the computer: said so" $(has "$o" '"tool":false' && has "$o" 'not on this computer'; echo $?) "$o"

# ---- 2. the confinement switch on: Landlock
if [ -n "$(python3 -c 'import ctypes,os;l=ctypes.CDLL(None,use_errno=True);print(1 if l.syscall(444,None,0,1)>0 else "")' 2>/dev/null)" ]; then
	touch $T/try-outside; rm -f $T/outside-written $T/state/inside-written
	o=$($T/fwupd-on list); rm -f $T/try-outside
	ok "2. confinement on: fwupdtool still lists" $(has "$o" '"Name":"Samsung SSD 980 500GB"'; echo $?) "$o"
	ok "2. ...writes its own folder, and nothing else" $([ -e $T/state/inside-written ] && [ ! -e $T/outside-written ]; echo $?) "$(ls $T $T/state)"
else
	echo "SKIP 2. no Landlock in this kernel"
fi

# ---- 3. rudolfd's request
: > $T/argv.log; C=$T/fw.json; L=$T/fw.lock
o=$($T/api $C $L "GET fw/list")
ok "3. GET fw/list: 200" $(has "$o" "200 OK|" ; echo $?) "$o"
B=${o#*|}
python3 - "$B" > $T/py 2>&1 <<'PY'
import json, sys
j = json.loads(sys.argv[1]); d = {x['name']: x for x in j['devices']}
assert j['ok'] and j['tool'], j
assert list(d) == ['System Firmware', 'Samsung SSD 980 500GB', 'Integrated Webcam'], list(d)   # (a device without a name left out)
s = d['System Firmware']; assert (s['vendor'], s['version'], s['updatable']) == ('ASUSTeK COMPUTER INC.', '1.0.3', True), s
u = s['update']; assert (u['version'], u['vendor']) == ('1.0.7', 'ASUSTeK'), u
assert u['notes'] == 'Firmware for the Vivobook — Fixes battery charging. Second line', u['notes']
assert 'update' not in d['Samsung SSD 980 500GB'] and d['Samsung SSD 980 500GB']['updatable'] is True
assert d['Integrated Webcam']['updatable'] is False and 'update' not in d['Integrated Webcam']
assert set(s) == {'name', 'vendor', 'version', 'updatable', 'update'} and set(u) == {'version', 'vendor', 'notes'}, (s, u)
print('ok')
PY
ok "3. ...each device's name, vendor, version and whether it can be updated; the update's version, vendor and first lines (no markup); a nameless device left out" $(grep -qx ok $T/py; echo $?) "$(cat $T/py)"
ok "3. ...fwupdtool run once for it (get-devices, get-updates)" $([ $(wc -l < $T/argv.log) = 2 ]; echo $?) "$(cat $T/argv.log)"
o=$($T/api $C $L "GET fw/list")
ok "3. asked again within 10 minutes: the same answer, fwupdtool not run again" $(has "$o" "200 OK|" && [ $(wc -l < $T/argv.log) = 2 ]; echo $?) "$(cat $T/argv.log)"
o=$($T/api $C $L "GET fw/list?fresh=1")
ok "3. ?fresh=1: fwupdtool run again" $(has "$o" '"name":"System Firmware"' && [ $(wc -l < $T/argv.log) = 4 ]; echo $?) "$(cat $T/argv.log)"
for m in "POST fw/list" "POST fw/install" "GET fw/update" "GET fw/refresh" "POST fw/list?fresh=1"; do
	o=$($T/api $C $L "$m"); ok "3. \"$m\": refused (read-only; only GET fw/list)" $(has "$o" "405" || has "$o" "404"; echo $?) "$o"
done
ok "3. ...and fwupdtool not run by any of them" $([ $(wc -l < $T/argv.log) = 4 ]; echo $?) "$(cat $T/argv.log)"
# two at once: one run of fwupdtool, both answered
: > $T/argv.log; rm -f $C; touch $T/slow
$T/api $C $L "GET fw/list?fresh=1" > $T/a1 & p1=$!; $T/api $C $L "GET fw/list" > $T/a2 & p2=$!; wait $p1; wait $p2; rm -f $T/slow
ok "3. two requests at once: fwupdtool run once, both answered" $(grep -q '"name":"System Firmware"' $T/a1 && grep -q '"name":"System Firmware"' $T/a2 && [ $(wc -l < $T/argv.log) = 2 ]; echo $?) "$(cat $T/argv.log; cat $T/a1 $T/a2 | head -c 300)"
echo garbage > $T/mode; o=$($T/api $C $L "GET fw/list?fresh=1"); rm -f $T/mode
ok "3. fwupdtool answering no JSON: an empty list and why" $(has "$o" '"devices":[]' && has "$o" 'could not list'; echo $?) "$o"
mv $T/root/fwupd $T/fwupd.away; o=$($T/api $C $L "GET fw/list?fresh=1"); mv $T/fwupd.away $T/root/fwupd
ok "3. no helper on the computer: 503" $(has "$o" "503"; echo $?) "$o"

# ---- 4. off unless asked; rudolf-rootd's line
calls=$(grep -l '"fwupd"' $SYS/rudolfd.c $SYS/rudolfd-*.inc 2>/dev/null | xargs -n1 basename | tr '\n' ' ')
ok "4. only the request asks for the list (nothing at start-up or at idle): the helper named in rudolfd-fw.inc alone" $([ "$calls" = "rudolfd-fw.inc " ] && [ $(grep -c 'api_fw(' $SYS/rudolfd.c) = 1 ]; echo $?) "$calls"
ok "4. rudolf-rootd runs the helper, with CAP_DAC_READ_SEARCH alone" $(grep -q '^static const char \*const HELPERS\[\] = {.* "fwupd",' $SYS/rudolf-rootd.c && grep -q '{ "fwupd", CB(CAP_DAC_READ_SEARCH) }' $SYS/rudolf-rootd-confine.h; echo $?)
echo "$((N-F))/$N passed"; [ $F = 0 ]
