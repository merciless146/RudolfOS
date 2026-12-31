#!/bin/sh
# 1.5.9 (plan Part 12, step 2): rudolfd's desktop/* requests for the native desktop engine, compiled from rudolfd.c: its
# cryptography against Node's WebCrypto (the browser's), accounts made exactly as the page makes them (fixtures/
# deskls.js), the sign-in (a wrong password refused and noted, the right one giving the page's own keys, five failures
# waiting, an account on the disk opening its encrypted folder with the page's key), the session for one-app pages,
# lock and unlock, logout locking the folder, the settings, pins and notifications' count of the signed-in account,
# and the files the page gives the shell. Needs root (a loop device with ext4's encryption, a private mount namespace)
# and node.   sh deskapi59_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$DAT_INNER" ] && exec env DAT_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/deskapi.XXXXXX)
mount -t tmpfs none /run; mkdir -p /run/rudolf
mkdir -p $T/efi/efivars; gcc -O2 -w -DEFIV="\"$T/efi/efivars\"" -DEFIDIR="\"$T/efi\"" -o $T/t $HERE/fixtures/deskapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
truncate -s 64M $T/img; mkfs.ext4 -q -F -O encrypt $T/img; mkdir $T/m; mount -o loop $T/img $T/m || { echo "SKIP: no loop device"; exit 0; }
R=$T/m/accounts; D=$T/home; RUNX=$T/run; mkdir -p $R $D $RUNX
N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 600)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
t() { $T/t $R $T/ls.json $D $RUNX "$@"; }
j() { node -e "const k=require('$T/$1');console.log($2)"; }
body() { printf '%s' "$1" > $T/b; }
# the cryptography
V=$T/keys.vec.json
ok "1. SHA-256 and SHA-512 as WebCrypto's" "$([ "$($T/t crypto sha256 abc)" = "$(j keys.vec.json k.sha256)" ] && [ "$($T/t crypto sha512 abc)" = "$(j keys.vec.json k.sha512)" ] && echo 1)"
ok "2. PBKDF2-SHA-256 (210 000 rounds) as WebCrypto's" "$([ "$($T/t crypto pbkdf2 password c2FsdHNhbHQ= 210000)" = "$(j keys.vec.json k.pbkdf2)" ] && echo 1)" "$($T/t crypto pbkdf2 password c2FsdHNhbHQ= 210000)"
ok "3. HKDF-SHA-512 as WebCrypto's (the home folder's key)" "$([ "$($T/t crypto hkdf $(printf '07%.0s' $(seq 32)) 'rudolf-os home folder' uX)" = "$(j keys.vec.json k.hkdf)" ] && echo 1)"
G=$($T/t crypto gcm $(j keys.vec.json k.gcmkey) $(j keys.vec.json k.gcmiv) $(j keys.vec.json k.gcmct))
ok "4. AES-256-GCM opens WebCrypto's box (41 bytes: a partial block)" "$([ "$G" = "$(j keys.vec.json k.gcmpt)" ] && echo 1)" "$G"
BAD=$(j keys.vec.json "k.gcmct.replace(/^./,c=>c=='A'?'B':'A')")
ok "5. ...and refuses it when changed (the tag)" "$([ "$($T/t crypto gcm $(j keys.vec.json k.gcmkey) $(j keys.vec.json k.gcmiv) $BAD)" = FAIL ] && echo 1)"
# accounts
o=$(t "GET accounts")
ok "6. accounts: names, roles and ids, the guest allowed, the last account" "$(echo "$o" | sed 's/^[^|]*|//' | node -e "const j=JSON.parse(require('fs').readFileSync(0));const a=j.accounts;console.log(a.length==4&&a[0].n=='Ann'&&a[0].r=='admin'&&a[1].id=='uBobC3d4'&&a[2].old&&a[3].key&&j.guest&&j.last=='uBobC3d4'&&j.setup?1:0)")" "$o"
ok "7. ...never a hash, salt or key" "$(echo "$o" | grep -q 'p2\$\|"h"\|"ks"\|"fk"\|aaaaaaaa' && echo 0 || echo 1)" "$o"
# sign-in
body '{"n":"Ann","p":"wrong"}'; o=$(t "POST login <$T/b")
ok "8. a wrong password is refused" "$(has "$o" '403')" "$o"
ok "9. ...and there is no session" "$(has "$(t 'GET session')" 404)"
body '{"n":"Ann","p":"pw-ann ü"}'; o=$(t "POST login <$T/b")
ok "10. the right password (not ASCII) signs in" "$(has "$o" '"id":"uAnnA1b2"')" "$o"
s=$(t "GET session" | sed 's/^[^|]*|//')
ok "11. the session gives the page's own keys (the password's key and the file key)" "$([ "$(echo "$s" | node -e "const s=JSON.parse(require('fs').readFileSync(0)),k=require('$T/keys.json').Ann;console.log(s.pk==k.pk&&s.fk==k.fk&&s.n=='Ann'&&s.r=='admin'?1:0)")" = 1 ] && echo 1)" "$s"
ok "12. ...kept root-only" "$([ "$(stat -c %a $RUNX/native-session)" = 600 ] && echo 1)"
body '{"n":"ann","p":"pw-ann ü"}'; ok "13. the name in any case, as the page" "$(has "$(t "POST login <$T/b")" '"n":"Ann"')"
o=$(t "GET settings" | sed 's/^[^|]*|//')
ok "14. settings: the account's own (bd95set:ID), only the shell's keys, the pins and the notifications' count" "$(echo "$o" | node -e "const j=JSON.parse(require('fs').readFileSync(0));const s=j.s;console.log(s.b1=='#112233'&&s.tb=='top'&&s.tbstyle=='candy'&&s.tbac===true&&s.twacm=='negative'&&s.h24===true&&s.dyn=='alpine'&&!('ignored' in s)&&j.pins.join()=='notepad,calc'&&j.notes==3&&j.gen==42&&j.acct=='uAnnA1b2'?1:0)")" "$o"
# lock and unlock
o=$(t "POST lock" "GET session")
ok "15. locked: the session is not given to new app windows" "$(echo "$o" | sed -n 2p | grep -c ' 423 ')" "$o"
body '{"p":"nope"}'; o=$(t "POST unlock <$T/b"); ok "16. unlock with a wrong password: refused" "$(has "$o" 403)" "$o"
body '{"p":"pw-ann ü"}'; o=$(t "POST unlock <$T/b" "GET session")
ok "17. ...with the right one: unlocked" "$(echo "$o" | sed -n 2p | grep -c '"pk"')" "$o"
# 1.6.2 (Part 39) an administrator's permission for a native app (librudolf-ui's rui_elevate): checked here, as the page checks it
body '{"n":"Ann","p":"pw-ann ü"}'; o=$(t "POST admin <$T/b"); ok "17b. desktop/admin: an administrator's right password allows" "$(has "$o" '"allowed"')" "$o"
body '{"n":"Ann","p":"nope"}'; o=$(t "POST admin <$T/b"); ok "17c. ...a wrong one is refused (403)" "$(has "$o" 403)" "$o"
body '{"n":"Bob","p":"bob-pass"}'; o=$(t "POST admin <$T/b"); ok "17d. ...and an account that is not an administrator, with its right password" "$(has "$o" 403)" "$o"
body '{"n":"Ann","p":"pw-ann ü"}'; o=$(t "GET admin"); ok "17e. ...only POST" "$(has "$o" 405)" "$o"
rm -f $RUNX/native-login-fails
o=$(t "POST logout" "GET session" "GET settings")
ok "18. logout ends the session; settings are the last ones again (bd95set)" "$(echo "$o" | sed -n 2p | grep -q ' 404 ' && echo "$o" | sed -n 3p | grep -q '"b1":"#445566"' && echo 1)" "$o"
# five failures
body '{"n":"Ann","p":"x"}'; o=$(t "POST login <$T/b" "POST login <$T/b" "POST login <$T/b" "POST login <$T/b" "POST login <$T/b" "POST login <$T/b")
ok "19. five wrong passwords: then a wait, as the page's sign-in screen" "$(echo "$o" | sed -n 6p | grep -c '429.*wait')" "$o"
body '{"n":"Ann","p":"pw-ann ü"}'; ok "20. ...even with the right password, until it is over" "$(has "$(t "POST login <$T/b")" 429)"
rm -f $RUNX/native-login-fails
body '{"n":"Ann","p":"pw-ann ü"}'; ok "20b. desktop/admin without anyone signed in on the native desktop: refused" "$(has "$(t "POST admin <$T/b")" 404)"
# 1.6.5: "Restart into Windows" at the sign-in screen (bootmenu/once): the administrator's password and the entry in one request
python3 - $T/efi/efivars <<'X'
import sys,struct
G='8be4df61-93ca-11d2-aa0d-00e098032b8c'; n=lambda t,s,b: bytes([t,s])+struct.pack('<H',len(b)+4)+b
p=n(4,1,struct.pack('<IQQ',1,2048,204800)+bytes(16)+bytes([2,2]))+n(4,4,'\\EFI\\Microsoft\\Boot\\bootmgfw.efi\0'.encode('utf-16-le'))+bytes([0x7f,0xff,4,0])
open(sys.argv[1]+'/Boot0003-'+G,'wb').write(struct.pack('<I',7)+struct.pack('<IH',1,len(p))+'Windows Boot Manager\0'.encode('utf-16-le')+p)
X
BN=$T/efi/efivars/BootNext-8be4df61-93ca-11d2-aa0d-00e098032b8c; b=
for x in '{"n":"Ann","p":"nope"}' '{"n":"Bob","p":"pw-bob"}' '{"n":"Ann"}' ''; do body "$x"; o=$(t "POST bootmenu/once?n=0003 <$T/b"); [ "$(has "$o" 403)" = 1 ] && [ ! -e $BN ] || b="$b/$x: $o"; body '{"n":"Ann","p":"pw-ann ü"}'; t "POST bootmenu/once?n=0009 <$T/b" >/dev/null; done
ok "20c. bootmenu/once, nobody signed in: a wrong password, an account that is no administrator's, none: refused, the firmware not asked" "$([ -z "$b" ] && echo 1)" "$b"
o=$(t "POST bootmenu/once?n=0009 <$T/b" "GET bootmenu/once?n=0003"); ok "20d. ...an entry that is not there, and a GET: refused" "$([ "$(echo "$o" | grep -c ' 400 ')" = 2 ] && [ ! -e $BN ] && echo 1)" "$o"
o=$(t "POST bootmenu/once?n=0003 <$T/b"); ok "20e. ...an administrator's: Windows once at the next start" "$([ "$(has "$o" ' 200 ')" = 1 ] && [ "$(od -An -tx1 $BN | tr -d ' \n')" = 070000000300 ] && echo 1)" "$o"
rm -f $BN; body '{"n":"Ann","p":"nope"}'; for i in 1 2 3 4 5; do t "POST bootmenu/once?n=0003 <$T/b" >/dev/null; done; body '{"n":"Ann","p":"pw-ann ü"}'; o=$(t "POST bootmenu/once?n=0003 <$T/b")
ok "20f. ...five wrong ones: then even the right one waits, as at the sign-in" "$([ "$(has "$o" ' 429 ')" = 1 ] && [ ! -e $BN ] && echo 1)" "$o"
timeout 16 tail -f /dev/null; t "POST bootmenu/once?n=0003 <$T/b" >/dev/null; rm -f $BN
# refused accounts
body '{"n":"Old","p":"x"}'; ok "21. a password from before 1.4: use Standard once" "$(has "$(t "POST login <$T/b")" 'older Rudolf OS')"
body '{"n":"Keyed","p":"k"}'; ok "22. an account with a security key: use Standard" "$(has "$(t "POST login <$T/b")" 'security key')"
body '{"n":"Nobody","p":"x"}'; ok "23. an account that does not exist: the same message as a wrong password" "$(has "$(t "POST login <$T/b")" 'user name or password is incorrect')"
body '{"guest":true}'; o=$(t "POST login <$T/b" "GET session"); ok "24. the guest signs in without a password or keys" "$(echo "$o" | sed -n 2p | grep -c '"r":"guest","pk":"","fk":""')" "$o"
t "POST logout" >/dev/null
# an account whose files are on the disk
body '{"n":"Bob","p":"bob-pass"}'; o=$(t "POST login <$T/b")
ok "25. an account on the disk: its encrypted folder is made and opened" "$([ "$(has "$o" '"id":"uBobC3d4"')" = 1 ] && [ -d $R/uBobC3d4/Documents ] && echo 1)" "$o"
echo hello > $R/uBobC3d4/Documents/a.txt
KHEX=$(j keys.json k.Bob.home); printf %s "$KHEX" > $T/k
o=$($T/t $R $T/ls.json $D $RUNX "POST logout"); n=$(ls $R/uBobC3d4/Documents 2>/dev/null)
ok "26. ...with the page's key: locked at logout, then opened by the key home56.js makes" "$([ "$n" != a.txt ] && echo 1)" "$n"
cat > $T/hk.c <<'EOF'
#define main rudolfd_main
#include "HERE/../../sys/rudolfd.c"
#undef main
int main(int c, char **v) { snprintf(home_root, sizeof home_root, "%s", v[1]); home_nobind = 1; unsigned char k[64]; for (int i = 0; i < 64; i++) k[i] = hexval(v[2][2 * i]) << 4 | hexval(v[2][2 * i + 1]); char e[200] = ""; int m = 0; int r = home_unlock("uBobC3d4", k, 0, e, sizeof e, &m); printf("%d %s\n", r, e); return r; }
EOF
sed -i "s|HERE|$HERE|" $T/hk.c; gcc -O1 -w -o $T/hk $T/hk.c -lz && $T/hk $R $KHEX >/dev/null
ok "27. ...the files are there again (the key is the page's)" "$([ "$(cat $R/uBobC3d4/Documents/a.txt 2>/dev/null)" = hello ] && echo 1)"
# the page's files for the shell
printf '{"apps":[{"k":"notepad","name":"Notepad","icon":"N"}],"bg":{"alpine":{"d":"a/x.webp","l":"a/y.webp"}}}' > $T/apps
o=$(t "POST apps <$T/apps" "GET apps"); ok "28. the start menu's list: written by the page, read by the shell" "$(echo "$o" | sed -n 2p | grep -c '"k":"notepad"')" "$o"
printf '{"apps":' > $T/bad; ok "29. ...only whole JSON" "$(has "$(t "POST apps <$T/bad")" 400)"
printf '\377\330\377\340fakejpeg' > $T/jpg; o=$(t "POST wallpaper?acct=uAnnA1b2 <$T/jpg" "GET wallpaper?acct=uAnnA1b2")
ok "30. a picture of your own: kept for the shell" "$(echo "$o" | sed -n 2p | grep -c fakejpeg)" "$o"
ok "31. ...only a JPEG, for a real account id" "$([ "$(has "$(t "POST wallpaper?acct=uAnnA1b2 <$T/apps")" 400)$(has "$(t "GET wallpaper?acct=../x")" 400)" = 11 ] && echo 1)"
ok "32. other desktop/ requests are left to rudolfd (engine, priority)" "$(has "$(t "GET engine")" 'not a desktop request')"
# 1.5.9 step 7: the picture of your own made from the page's database mirror (idbm), as the page names its records
rm -rf $D/.rudolf-wallpaper; mkdir -p $D/.rudolf-idb
node -e "
const n=(db,st,key)=>{let h=0xcbf29ce484222325n;const b=new TextEncoder().encode(db+'\0'+st+'\0'+JSON.stringify(key));for(const c of b){h^=BigInt(c);h=(h*0x100000001b3n)&0xffffffffffffffffn}return h.toString(16).padStart(16,'0')};
const fs=require('fs'),jpg=Buffer.from([0xff,0xd8,0xff,0xe0,...Buffer.from('mirrored picture')]),j2=Buffer.from([0xff,0xd8,0xff,0xe0,...Buffer.from('second picture')]);
fs.writeFileSync('$D/.rudolf-idb/'+n('rudolfos','kv','wp:mp1abc')+'.json',JSON.stringify({db:'rudolfos',store:'kv',key:'wp:mp1abc',v:'data:image/jpeg;base64,'+jpg.toString('base64')}));
fs.writeFileSync('$T/second.jpg',j2)"
body '{"n":"Ann","p":"pw-ann ü"}'; t "POST login <$T/b" >/dev/null
o=$(t "GET settings" | sed 's/^[^|]*|//')
ok "33. a picture of your own that no page has given yet: made from the page's database mirror (the first start of Native)" "$(echo "$o" | grep -q '"wallpaper":true,"wpacct":"uAnnA1b2"' && grep -q 'mirrored picture' $D/.rudolf-wallpaper/uAnnA1b2.jpg && [ "$(cat $D/.rudolf-wallpaper/uAnnA1b2.img)" = mp1abc ] && echo 1)" "$o"
o=$(t "GET wallpaper?acct=uAnnA1b2"); ok "34. ...and given to the shell; the display scale is in the settings" "$([ "$(has "$o" 'mirrored picture')" = 1 ] && t "GET settings" | grep -q '"scale":125' && echo 1)" "$o"
o=$(t "POST wallpaper?acct=uAnnA1b2&img=other1 <$T/second.jpg" "GET wallpaper?acct=uAnnA1b2")
ok "35. a copy of another picture (the page changed it, the settings not yet written) is replaced by the settings' picture" "$(echo "$o" | sed -n 2p | grep -c 'mirrored picture')" "$o"
o=$(t "POST logout" "GET settings" | sed -n 2p); ok "36. before sign-in: the last account's picture only if the last settings (bd95set) show it" "$(has "$o" '"wallpaper":false,"wpacct":""')" "$o"
# 1.6.0 (Part 12, item 1): where the shell put the desktop's icons
printf '{"Notepad":[3,1]}' > $T/cells; o=$(t "GET cells?acct=uAnnA1b2" "POST cells?acct=uAnnA1b2 <$T/cells" "GET cells?acct=uAnnA1b2" "POST cells?acct=uAnnA1b2 <$T/bad" "GET cells?acct=../x")
ok "37. the desktop's icons' places: none at first, then kept per account; only whole JSON, a real account" "$(echo "$o" | sed -n 1p | grep -q '|{}$' && echo "$o" | sed -n 3p | grep -q '"Notepad":\[3,1\]' && echo "$o" | sed -n 4p | grep -q 400 && echo "$o" | sed -n 5p | grep -q 400 && echo 1)" "$o"
# 1.6.0 (Part 12, item 2): the desktop's widgets: the page's list, the shell's own while the page's is the one it replaced
body '{"n":"Ann","p":"pw-ann ü"}'; t "POST login <$T/b" >/dev/null
wgls() { node -e "const f=require('fs'),l=JSON.parse(f.readFileSync('$T/ls.json'));l.data['bd95widgets:uAnnA1b2']=process.argv[1];l.data.bd95wloc=JSON.stringify({lat:1,lon:2,name:'X',cc:'US'});l.data.bd95wunit='\"C\"';f.writeFileSync('$T/ls.json',JSON.stringify(l))" "$1"; }
wgls '[{"t":"clock","x":10,"y":20,"txt":""}]'; o=$(t "GET settings" | sed 's/^[^|]*|//')
ok "38. widgets: the page's list, the weather's place and unit, in the settings" "$(echo "$o" | grep -q '"widgets":\[{"t":"clock","x":10,"y":20,"txt":""}\],"wgown":false,"wloc":{"lat":1,"lon":2,"name":"X","cc":"US"},"wunit":"C"' && echo 1)" "$o"
printf '%s' '[{"t":"note","x":5,"y":6,"txt":"a b"}]' > $T/wg; o=$(t "POST widgets?acct=uAnnA1b2 <$T/wg" "GET settings" "POST widgets?acct=uAnnA1b2 <$T/bad" "POST widgets?acct=../x <$T/wg")
ok "39. ...the shell's own list wins while the page's is unchanged; only a JSON array, a real account" "$(echo "$o" | sed -n 2p | grep -q '"widgets":\[{"t":"note","x":5,"y":6,"txt":"a b"}\],"wgown":true' && echo "$o" | sed -n 3p | grep -q 400 && echo "$o" | sed -n 4p | grep -q 400 && echo 1)" "$o"
wgls '[{"t":"cal","x":1,"y":2,"txt":""}]'; o=$(t "GET settings" | sed 's/^[^|]*|//')
ok "40. ...and the page's again once the page's own list changes (another engine's desktop)" "$(echo "$o" | grep -q '"widgets":\[{"t":"cal","x":1,"y":2,"txt":""}\],"wgown":false' && echo 1)" "$o"
# 1.6.0 (the owner's Vivobook, 2026-11-17: "the desktop still takes several minutes to add icons" on Native) at sign-in several pages
# give the catalogue at once (do-start, the service page, the portal's page, a window opened): each request is a process of its
# own, and all wrote the same NAME.tmp, so all but one were refused ("desktop/apps Error: could not save" in the laptop's log)
# and the file kept could be two catalogues run together (not JSON: the shell then had no icons until a later one). 8 at once:
for i in 1 2 3 4 5 6 7 8; do node -e "const a=[];for(let j=0;j<3000;j++)a.push({k:'app$i'+'_'+j,name:'App $i '+j,icon:'x'.repeat(30)});process.stdout.write(JSON.stringify({apps:a,desk:[{n:'D$i'}],acct:'uAnnA1b2'}))" > $T/cat$i; done
for r in 1 2 3; do for i in 1 2 3 4 5 6 7 8; do t "POST apps <$T/cat$i" > $T/o$i & done; wait
	for f in $D/.rudolf-apps.json $D/.rudolf-apps/uAnnA1b2.json; do node -e "JSON.parse(require('fs').readFileSync('$f'))" 2>/dev/null || echo "bad $f" >> $T/race; done
	for i in 1 2 3 4 5 6 7 8; do grep -q '"saved"' $T/o$i || echo "refused $i: $(head -c 120 $T/o$i)" >> $T/race; done; done
ok "41. the catalogue given by 8 pages at once (three times): every one saved, the file always one whole catalogue, the account's too" "$([ ! -s $T/race ] && [ -z "$(ls -a $D $D/.rudolf-apps | grep "\.tmp$")" ] && echo 1)" "$(sort $T/race 2>/dev/null | uniq -c | sort -rn | head -12)"
umount $T/m; rm -rf $T
echo "$((N-F))/$N passed"; [ $F = 0 ]
