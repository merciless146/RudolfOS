#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 7, steps 3 to 6): the Chromium window opened from Oracle, where extensions run. rudolfd's own code
# (rudolfd-extwin.inc, compiled from rudolfd.c: fixtures/extwin163.c) with its places moved into a folder: the vetted list read
# from the system only, the window's policy (every other extension refused, the vetted ones allowed, this computer's addresses out
# of every extension's reach, native messaging for KeePassXC alone and only when it is installed, Ruffle forced as everywhere, the
# administrator's switch), its folder made from the machine's without the machine's extension policy, the addresses the window may
# open (never .onion), and the requests' refusals (Guest, an account not signed in, a bad address); then the start (a mount
# namespace of its own, the desktop's user), the sign-out, the drives helper's checks and the page's and Settings' parts, as
# written.   sh extwin163_t.sh   (needs gcc and python3)
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; INC=$SYS/rudolfd-extwin.inc; DESK=$HERE/../../../desktop
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $3}"; F=$((F+1)); fi; }
W=$(mktemp -d); trap 'rm -rf $W' EXIT
gcc -O1 -w -o $W/t $HERE/fixtures/extwin163.c -lz 2>$W/cc || { cat $W/cc; echo "FAIL build"; exit 1; }
mkdir -p $W/mad $W/ext; VET=$SYS/root/usr/share/rudolf/ext-vetted.txt
t() { EXW_VET=${VETF:-$VET} EXW_RUF=$W/ext/policy-ruffle.json EXW_CONF=$W/extwin.conf EXW_KPX=$W/kpx EXW_POL=$W/pol EXW_MAD=$W/mad $W/t "$@"; }
J() { python3 -c "import json,sys; p=json.load(sys.stdin); $1" 2>&1; }

o=$(t VET)
ok "1. the vetted list: seven, each a Chrome Web Store id (Bitwarden, 1Password, KeePassXC-Browser, Proton Pass, uBlock Origin Lite, Privacy Badger, Dark Reader)" "$(echo "$o" | grep -q '^VET 7 nngceckbapebfimnlniiiahkandclblb aeblfdkhhhdcdjpifhhbdiojplfjncoa oboonakemofpalcgghocfoadofidjkkk ghmbeldphafepmbegfdlkpapadhbakde ddkjiahejlhfcafbddmgiahcphecmpfh pkehgijcmpdhfbdbbnkijodmdjhbjlgp eimadpbcbfnmbkopoojfekhnkhdbieeh$' && echo 1)" "$o"
printf 'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz\tBad\tx\t1\tx\naaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\tFine\tx\t1\tx\n# a comment\naaaaaaaaaaaaaaaaaaaaaaaaaaaaaaab\ttoo few fields\n' > $W/vet2
o=$(VETF=$W/vet2 t VET)
ok "2. a line that is not an id, or not five fields, is left out" "$([ "$o" = "VET 1 aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" ] && echo 1)" "$o"
ok "3. the list is read from the system only: its one place is /usr/share/rudolf (the base layer, checked against the signed release list), never the drive" "$(grep -q 'exw_vet\[300\] = "/usr/share/rudolf/ext-vetted.txt"' $INC && [ "$(grep -cw 'exw_vet' $INC)" = 2 ] && ! grep -rq 'ext-vetted' $SYS/root/usr/lib/rudolf/session $SYS/rudolfd.c && echo 1)" "$(grep -n exw_vet $INC | cut -c1-80)"

# ---- the policy
o=$(t POL | J "s=p['ExtensionSettings']; a=s['*']; print(a['installation_mode'], '127.0.0.1' in str(a['runtime_blocked_hosts']), len([k for k,v in s.items() if v.get('installation_mode')=='allowed']), all('*://127.0.0.1' in v['runtime_blocked_hosts'] and '*://localhost' in v['runtime_blocked_hosts'] and '*://[::1]' in v['runtime_blocked_hosts'] for v in s.values()), p['NativeMessagingBlocklist'], p['NativeMessagingAllowlist'], p['ExtensionDeveloperModeSettings'], p['ExtensionAllowedTypes'], p['BlockExternalExtensions'])")
ok "4. the policy: every other extension blocked, the seven allowed, every one of them kept off localhost, 127.0.0.1 and [::1]; no native messaging; no developer mode, only extensions, none from outside the Web Store" "$([ "$o" = "blocked True 7 True ['*'] [] 1 ['extension'] True" ] && echo 1)" "$o"
mkdir $W/kpx; o=$(t POL | J "print(p['NativeMessagingAllowlist'])"); rmdir $W/kpx
ok "5. KeePassXC from Flathub installed: its host, and only that one, allowed" "$([ "$o" = "['org.keepassxc.keepassxc_browser']" ] && echo 1)" "$o"
echo "any=1" > $W/extwin.conf; o=$(t POL | J "print(p['ExtensionSettings']['*']['installation_mode'], '*://127.0.0.1' in p['ExtensionSettings']['*']['runtime_blocked_hosts'])"); rm $W/extwin.conf
ok "6. the administrator's switch on: any extension allowed, still kept off this computer's addresses" "$([ "$o" = "allowed True" ] && echo 1)" "$o"
printf '{"ExtensionSettings":{"*":{"installation_mode":"blocked"},"abcdefghijklmnopabcdefghijklmnop":{"installation_mode":"force_installed","update_url":"http://127.0.0.1:8731/ext/update.xml"}}}\n' > $W/ext/policy-ruffle.json
o=$(t POL | J "s=p['ExtensionSettings']['abcdefghijklmnopabcdefghijklmnop']; print(s['installation_mode'], s['update_url'], len([k for k,v in p['ExtensionSettings'].items() if v.get('installation_mode')=='force_installed']))")
ok "7. Ruffle forced from the update address, as in every window, and nothing else forced (the web frames extension is the desktop page's alone)" "$([ "$o" = "force_installed http://127.0.0.1:8731/ext/update.xml 1" ] && echo 1)" "$o"
# ---- its folder
printf '{"DownloadDirectory":"/x"}\n' > $W/mad/rudolf.json; printf '{"ExtensionSettings":{"*":{"installation_mode":"blocked"}}}\n' > $W/mad/rudolf-ext.json; ln -s /etc/passwd $W/mad/link.json; echo x > $W/mad/notes.txt
mkdir -p $W/pol; echo old > $W/pol/stale.json
o=$(t POLDIR)
ok "8. the window's folder: the machine's other policies copied, its own extension policy in place of the machine's, nothing else (no link followed, no stale file)" "$([ "$o" = "POLDIR 0 " ] && [ "$(ls $W/pol | tr '\n' ' ')" = "rudolf-ext.json rudolf.json " ] && cmp -s $W/mad/rudolf.json $W/pol/rudolf.json && ! grep -q '"blocked"}}}' $W/pol/rudolf-ext.json && grep -q '"allowed"' $W/pol/rudolf-ext.json && [ "$(stat -c %a $W/pol)" = 755 ] && [ "$(stat -c %a $W/pol/rudolf-ext.json)" = 644 ] && echo 1)" "$o $(ls $W/pol)"
chmod 777 $W/pol; o=$(t POLDIR); chmod 755 $W/pol
ok "9. a folder others could write is refused, nothing written" "$(echo "$o" | grep -q "POLDIR -1 the window's policy folder is not root's own" && echo 1)" "$o"
# ---- addresses
o=$(t URL https://example.com/a URL http://example.com URL chrome://extensions/ URL 'chrome://extensions/?id=nngceckbapebfimnlniiiahkandclblb' | awk '{print $2}' | tr -d '\n')
ok "10. a web address, Chromium's extensions page and one extension's page: opened" "$([ "$o" = 1111 ] && echo 1)" "$o"
o=$(t URL https://abc.onion/ URL https://ABC.ONION./x URL 'https://u@abc.onion:8443/' URL 'chrome://extensions/?id=zzz' URL 'chrome://settings/' URL 'javascript:alert(1)' URL 'file:///etc/passwd' URL "https://a.b/'x" URL 'https://a.b/$(x)' | awk '{print $2}' | tr -d '\n')
ok "11. never an .onion address (any case, a trailing dot, a port, a user), another chrome:// page, javascript:, file:, quotes or \$" "$([ "$o" = 000000000 ] && echo 1)" "$o"
# ---- the requests
o=$(t POST 'oracle/extwin?acct=guest&url=https://example.com/' POST 'oracle/extwin?acct=ann&url=https://example.com/' GET 'oracle/extwin?acct=ann&url=https://example.com/' GET 'oracle/ext?acct=ann')
ok "12. Guest has no window; an account not signed in now gets neither the window nor its list; GET is no way to open it" "$(echo "$o" | sed -n 1p | grep -q '403.*Guest has no Chromium window' && echo "$o" | sed -n 2p | grep -q '403.*only the account signed in now' && echo "$o" | sed -n 3p | grep -q 405 && echo "$o" | sed -n 4p | grep -q '403.*only the account signed in now' && echo 1)" "$o"
o=$(t GET 'oracle/ext?acct=guest' | sed 's/^[^|]*|//' | J "print(p['guest'], len(p['vetted']), any(v['installed'] for v in p['vetted']))")
ok "13. Guest's list says it is Guest's, and nothing in it is installed" "$([ "$o" = "True 7 False" ] && echo 1)" "$o"
o=$(t POST 'oracle/ext?acct=guest&any=1')
ok "14. the switch without an administrator's name and password: refused" "$(echo "$o" | grep -q '403' && [ ! -e $W/extwin.conf ] && echo 1)" "$o"

# ---- the start, as written (it needs root and a desktop: the owner's checks)
B=$(awk '/^static int exw_open\(/{f=1} f{print} f&&/^}/{exit}' $INC)
ok "15. the window starts only for the account signed in now (owm_session), not Guest, an address checked again, and never beside another account's window" "$(echo "$B" | grep -q 'owm_session(acct, id, sizeof id)' && echo "$B" | grep -q 'exw_url_ok(url)' && echo "$B" | grep -q "another account's Chromium window is still open" && echo 1)"
ok "16. its policy is mounted for it alone: its own mount namespace, private, the folder bound over the machine's read-only (nosuid, nodev, noexec), or it does not start" "$(echo "$B" | grep -q 'unshare(CLONE_NEWNS)' && echo "$B" | grep -q 'MS_REC | MS_PRIVATE' && echo "$B" | grep -q 'mount(exw_pol, exw_mad, NULL, MS_BIND, NULL)' && echo "$B" | grep -q 'MS_BIND | MS_REMOUNT | MS_RDONLY | MS_NOSUID | MS_NODEV | MS_NOEXEC' && echo "$B" | grep -q '_exit(125)' && echo 1)"
ok "17. Chromium runs as the desktop's user (never root), in the desktop's memory group, with no LD_ variables passed on, no --load-extension, its own class and the account's own profile; incognito for a private window" "$(echo "$B" | grep -q 'setuid(pw->pw_uid) || !getuid()' && echo "$B" | grep -q 'cgroup/desktop' && echo "$B" | grep -q 'strcmp(e, "LD_PRELOAD")' && echo "$B" | grep -q '!strstr(t, "extension")' && echo "$B" | grep -q -- '--class=RudolfExt' && echo "$B" | grep -q -- '--incognito' && echo 1)"
ok "18. the profile: in the account's encrypted Oracle folder (its home folder's key, checked) when it keeps its websites encrypted, else its own clear folder" "$(grep -A12 '^static int exw_profile' $INC | grep -q 'owm_at(wfd, "extwin", 1, 0)' && grep -A12 '^static int exw_profile' $INC | grep -q 'memcmp(sid, hid, sizeof hid)' && echo 1)"
ok "19. at sign-out the window is closed before the account's folder is locked" "$(grep -B1 '{ int held = 0; owm_umount(acct, &held)' $SYS/rudolfd-home.inc | grep -q 'exw_close(acct)' && echo 1)"
D=$(awk '/if \(!strcmp\(op, "ext-window"\)\)/{f=1} f{print} f&&/^\t}/{exit}' $SYS/rudolf-drives.c)
ok "20. the drives helper checks again: no checksum, three arguments, 0 or 1, not Guest, an account that is one and not removed, a plain address; then drives-home" "$(echo "$D" | grep -q 'n != 3' && echo "$D" | grep -q 'acct_ok(a\[0\])' && echo "$D" | grep -q 'a removed account' && echo "$D" | grep -q "strchr(\"'" && echo "$D" | grep -q '"drives-home", "ext-window"' && grep -q 'exw_open(argv\[2\]' $SYS/rudolf-drives-home.c && echo 1)"
ok "21. KeePassXC's host: Flathub's own proxy, nothing read" "$(grep -q '^exec flatpak run --command=keepassxc-proxy org.keepassxc.KeePassXC "\$@"$' $SYS/root/usr/lib/rudolf/keepassxc-proxy && [ -x $SYS/root/usr/lib/rudolf/keepassxc-proxy ] && echo 1)"
# ---- the page and Settings
X=$DESK/extwin63.js
ok "22. Oracle's ☰: Open in a Chromium window (incognito from a private window), never from a Tor window or Guest; Extensions… (the reminder); Lite's Open in Chromium replaced" "$(grep -q "'Open in a Chromium window (incognito)'" $X && grep -q '!k.tor && typeof USER' $X && grep -q "\['Chrome Web Store extensions…'" $X && grep -q "e\[0\] != 'Open in Chromium'" $X && echo 1)"
ok "23. the reminder: its words, Open in a Chromium window and Learn more (about:safety#extensions-desktop); also on an extension's Web Store page in an Oracle tab" "$(grep -q "Extensions only run in a Chromium window opened from Oracle" $X && grep -q "browser('about:safety#extensions-desktop')" $X && grep -qF 'chromewebstore\.google\.com\/detail\/' $X && echo 1)"
ok "24. Settings › Oracle › Extensions on both engines: the list, Get or Manage, the administrator's switch (an administrator's name and password), Open a Chromium window" "$(grep -q "exwSection" $X && grep -q "elevate(on ?" $X && grep -q 'exw_part();' $SYS/apps/settings_web.c && grep -q 'rui_elevate_cred(SW, on ?' $SYS/apps/settings_web.c && grep -q '"Open a Chromium window"' $SYS/apps/settings_web.c && echo 1)"
ok "25. about:safety's entry says the window as built (no more 'will run' or 'until that window is built')" "$(grep -q "Extensions run in a <b>Chromium window opened from Oracle</b>" $DESK/orasafe63.js && ! grep -q 'Until that window is built' $DESK/orasafe63.js && echo 1)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
