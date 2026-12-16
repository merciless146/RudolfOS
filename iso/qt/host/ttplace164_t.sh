#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 1, item 5): an administrator approves one place the page's HTML check refused: rudolfd's half
# (rudolfd-ttplace.inc), its own code over HTTP (fixtures/ttplaceapi.c: handle(), so the token, csp/report, the permission and the
# page are rudolfd's), with a small page of the test's own as the release. A refused place listed once, with the page's own code
# and never what was written; what cannot be approved said; approved only with an administrator's permission for this request (never
# a standard account's, a guest's, another request's, nor with "Ask again" off); the list a root-only file; the page given the place
# and the "default" policy named only then, and only for the place; a later release: the place found where it moved to, dropped
# when converted; removed with nothing asked.      sh ttplace164_t.sh   (node and zlib's headers; port 8771)
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/ttp164.XXXXXX); PORT=${TTP_PORT:-8771}; SP=; trap '[ -n "$SP" ] && kill $SP 2>/dev/null; rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }; no() { case "$1" in *"$2"*) echo 0;; *) echo 1;; esac; }
mkdir -p $T/www/a $T/www/lib $T/run $T/persist/var/log $T/persist/etc
touch $T/run/persistent
gcc -O1 -w ${ZINC:+-I$ZINC} -DWWW="\"$T/www\"" -DPERSIST="\"$T/persist\"" -DRUN="\"$T/run\"" -DFRESH_TTL=60 -o $T/api $HERE/fixtures/ttplaceapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
PW() { node -e "console.log(require('$T/keys.json')[process.argv[1]].pw)" $1; }; APW=$(PW Ann); BPW=$(PW Bob)
TT=$(sed -n "s/^#define CSP_TT \"\(.*\)\"$/\1/p" $HERE/../../sys/rudolfd.c); U=http://127.0.0.1:$PORT; TOK=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa; L=$T/persist/etc/rudolf/tt-approved; H=$T/persist/var/log/health.log
# the release's page: $1 lines before, $2 the place's line
page() { { printf '<!doctype html>\n<html><head><meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="script-src x; %s">\n</head><body><script>\n' "$TT"; printf "$1"
  printf 'const é="→ 𝄞";\n%s\nfunction two(e,h){e["inner"+"HTML"]=h}\nfunction dup(e,h){e.innerHTML=h}\nconst twice=1;\nfunction dup(e,h){e.innerHTML=h}\nconst twice=1;\nconst plain=6*7;\n</script></body></html>\n' "$2"; } > $T/www/index.html; }
PL='function put(é,k,h){/* 𝄞 */é[k]=h}   // the place'
start() { [ -n "$SP" ] && kill $SP 2>/dev/null; $T/api serve $PORT $T/ls.json > $T/out 2>&1 & SP=$!; i=0; while [ $i -lt 50 ] && ! grep -q ready $T/out; do timeout 0.1 tail -f /dev/null; i=$((i+1)); done; }
g() { curl -s -H "X-Rudolf-Token: $TOK" "$U/api/$1"; }
p() { q=$1; shift; curl -s -w ' [%{http_code}]' -X POST -H "X-Rudolf-Token: $TOK" -H 'Expect:' "$@" "$U/api/$q"; }
grant() { node -e 'process.stdout.write(JSON.stringify({n:process.argv[1],p:process.argv[2]}))' "$2" "$3" > $T/b; p "fresh/grant?for=$1" --data-binary @$T/b | sed -n 's/.*"grant":"\([0-9a-f]*\)".*/\1/p'; }
# a report as Chromium sends it: the file, line, column, sample (and the document's address)
rep() { printf '{"csp-report":{"document-uri":"%s/%s","violated-directive":"require-trusted-types-for","effective-directive":"require-trusted-types-for","disposition":"enforce","blocked-uri":"trusted-types-sink","source-file":"%s","line-number":%s,"column-number":%s,"script-sample":"%s"}}' "$U" "$5" "$1" "$2" "$3" "$4" > $T/r; curl -s -X POST --data-binary @$T/r $U/api/csp/report > /dev/null; }
J() { node -e 'const j=JSON.parse(require("fs").readFileSync(0,"utf8"));console.log(eval(process.argv[1]))' "$1"; }
col() { node -e 'const [a,b]=process.argv.slice(1);console.log(a.indexOf(b)+1)' "$1" "$2"; }
page '' "$PL"; start; LN=$(grep -n 'the place$' $T/www/index.html | cut -d: -f1); C=$(col "$PL" '[k]=h')
curl -s -D $T/h0 $U/ > $T/p0
ok "1. nothing approved: the page and its policy as before: no \"default\", no places in it, no list kept" "$(grep -q "trusted-types rudolf-doc rudolf-ui rudolf-url; report-uri" $T/h0 && echo 1)$(no "$(cat $T/h0 $T/p0)" default)$(no "$(cat $T/p0)" rudolfd-tt)$([ ! -e $L ] && echo 1 || echo 0)" "$(cat $T/h0)"
o=$(g tt/places); ok "2. nothing refused: an empty list" "$(has "$o" '"refused":[],"more":0,"approved":[]')" "$o"
S='Element innerHTML|<p>Ann: my PIN is 4471</p>'; for i in 1 2 3; do rep $U/ $LN $C "$S"; done; o=$(g tt/places)
ok "3. refused three times: listed once, approvable, with its line, sink and the page's own code (columns counted as the engines do: é, →, 𝄞)" "$(echo "$o" | J 'j.refused.length==1&&j.refused[0].can===true&&j.refused[0].line=='$LN'&&j.refused[0].sink=="Element innerHTML"&&j.refused[0].file=="-"&&j.refused[0].code.startsWith("function put(é,k,h)")?1:0')" "$o"
ok "4. ...never what was written" "$(no "$o" 4471)$(! grep -rq 4471 $T/run $T/persist && echo 1 || echo 0)" "$o"
ID=$(echo "$o" | J 'j.refused[0].id')
PLN=$(grep -n 'const plain' $T/www/index.html | cut -d: -f1); DL=$(grep -n 'function dup' $T/www/index.html | tail -1 | cut -d: -f1); TW=$(grep -n 'function two' $T/www/index.html | cut -d: -f1)
rep $U/ $PLN 7 'Element innerHTML|x'; rep $U/ 9999 3 'Element innerHTML|x'; rep about:srcdoc 2 3 'Element innerHTML|x'; rep $U/ $TW 30 'HTMLScriptElement text|x'; rep $U/a/../../../etc/passwd 1 1 'Element innerHTML|x'
o=$(g tt/places); cant() { echo "$o" | J "const r=j.refused.find(x=>$1);r&&r.can===false&&/$2/.test(r.why)?1:0"; }
ok "5. listed, never approvable: a line that writes no HTML, a line that is not there, a frame's own page, a script's text, a file not the page's" "$(cant "x.line==$PLN" 'does not write HTML')$(cant 'x.line==9999' 'not in the page')$(cant 'x.file=="about:srcdoc"' 'frame of its own')$(cant "x.line==$TW" 'run a script')$(cant 'x.file=="passwd"' 'not in the desktop')" "$o"
printf 'a\nfunction q(e,h){Object.assign(e,{innerHTML:h})}\nb\n' > $T/www/lib/q.js; rep $U/lib/q.js 2 18 'Element innerHTML|x'
OA=0123456789abcdef; { echo '<!doctype html><script>window.__OAPAGE=1;</script>'; sed 1d $T/www/index.html; } > $T/www/a/$OA.html; rep "$U/" $LN $C 'Element innerHTML|x' "?oa=$OA"; rep "$U/?oa=$OA" $LN $((C+3)) 'x' "?oa=$OA"
o=$(g tt/places); ok "6. a place of one of the page's scripts is listed; one in an app's window (the apps' page) is the desktop's when it is the same code; WebKit's report (no sink, the address whole) too" "$(echo "$o" | J 'j.refused.some(x=>x.file=="q.js"&&x.can)&&!j.refused.some(x=>x.file=="'$OA'.html"&&x.col=='$C')&&j.refused.some(x=>x.file=="'$OA'.html"&&x.sink=="-"&&x.can)?1:0')" "$o"
# --- approving
o=$(p "tt/approve?id=$ID"); ok "7. approve with no permission (what a script in the page can send): 403, the administrator named, nothing kept" "$(has "$o" '[403]')$(has "$o" '"fresh":"tt/approve"')$([ ! -e $L ] && echo 1 || echo 0)" "$o"
o=$(grant tt/approve Bob "$BPW")$(grant tt/approve Guest '')$(grant tt/approve Ann wrong); ok "8. a permission asked for by a standard account, a guest, an administrator with a wrong password: none given" "$([ -z "$o" ] && echo 1 || echo 0)" "$o"
G=$(grant tt/remove Ann "$APW"); G2=$(grant devlink/on Ann "$APW"); o=$(p "tt/approve?id=$ID" -H "X-Rudolf-Fresh: $G2"); ok "9. another request's permission: refused" "$(has "$o" '[403]')$([ -z "$G" ] && echo 1 || echo 0)$([ ! -e $L ] && echo 1 || echo 0)" "$o"
GS=$(grant fresh/switch Ann "$APW"); p 'fresh/switch?on=0' -H "X-Rudolf-Fresh: $GS" > /dev/null; o=$(p "tt/approve?id=$ID"); s=$(g fresh/switch); p 'fresh/switch?on=1' > /dev/null
ok "10. with \"Ask again before system changes\" off: still refused without the permission" "$(has "$s" '"on":false')$(has "$o" '[403]')$([ ! -e $L ] && echo 1 || echo 0)" "$s $o"
G=$(grant tt/approve Ann "$APW"); o=$(p "tt/approve?id=$(echo "$ID" | tr 0-9 1-90)" -H "X-Rudolf-Fresh: $G"); G=$(grant tt/approve Ann "$APW"); BAD=$(g tt/places | J 'j.refused.find(x=>x.line=='$PLN').id'); o2=$(p "tt/approve?id=$BAD" -H "X-Rudolf-Fresh: $G")
o3=$(G=$(grant tt/approve Ann "$APW"); p "tt/approve?id=../../x" -H "X-Rudolf-Fresh: $G"); ok "11. an administrator's permission, but a place never refused, one that cannot be approved, or no place at all: refused" "$(has "$o" '[404]')$(has "$o2" '[409]')$(has "$o3" '[400]')$([ ! -e $L ] && echo 1 || echo 0)" "$o $o2 $o3"
G=$(grant tt/approve Ann "$APW"); o=$(p "tt/approve?id=$ID" -H "X-Rudolf-Fresh: $G"); l=$(g tt/places)
ok "12. with an administrator's permission for it: approved; shown with who and when, no longer among the refused; the others still are" "$(has "$o" '[200]')$(echo "$l" | J 'const a=j.approved;a.length==1&&a[0].id=="'$ID'"&&a[0].who=="Ann"&&Math.abs(a[0].when-Date.now()/1000)<60&&!j.refused.some(x=>x.id=="'$ID'")&&j.refused.length>5?1:0')" "$o $l"
ok "13. the list root's alone (0600); the approval reported in the health log with the code, to be converted" "$([ "$(stat -c %a $L)" = 600 ] && echo 1 || echo 0)$(grep -q 'Ann approved ONE refused place.*to be converted in the next release: function put' $H && echo 1 || echo 0)" "$(ls -l $L; tail -2 $H)"
o=$(p "tt/approve?id=$ID" -H "X-Rudolf-Fresh: $G"); ok "14. the permission used again: refused (it answers one request)" "$(has "$o" '[403]')" "$o"
# --- the page with it
curl -s -D $T/h1 $U/ > $T/p1; D=$(sed -n 's/.*id="rudolfd-tt">\([^<]*\)<.*/\1/p' $T/p1)
ok "15. the page now has that one place, as data, where its file has it; the header and the page's own policy name \"default\", nothing else changed" "$([ "$D" = "[[\"-\",$LN,$C,\"Element innerHTML\"]]" ] && echo 1 || echo 0)$(grep -q "rudolf-url default; report-uri" $T/h1 && echo 1 || echo 0)$(grep -q "rudolf-url default\">$" $T/p1 && echo 1 || echo 0)$([ "$(sed 's/<script type="application\/json" id="rudolfd-tt">[^<]*<\/script>//; s/rudolf-url default"/rudolf-url"/' $T/p1 | cmp - $T/p0 && echo same)" = same ] && echo 1 || echo 0)" "$D $(cat $T/h1)"
ok "16. the page served has the file's lines (a report's line is the file's)" "$([ "$(grep -n 'the place$' $T/p1 | cut -d: -f1)" = "$LN" ] && echo 1 || echo 0)"
sed -n 's/.*id="rudolfd-tt">\([^<]*\)<.*/\1/p' > $T/d2 <<X
$(curl -s "$U/?oa=$OA")
X
ok "17. the native apps' page gets the place where it is in that page" "$(has "$(cat $T/d2)" "[[\"-\",$LN,$C,")" "$(cat $T/d2)"
# --- later releases
page 'const a=1;\nconst b=2;\n' "$PL"; $T/api start; curl -s $U/ > $T/p2; o=$(g tt/places)
ok "18. a release where the same code moved: still approved, at its new line" "$(has "$(cat $T/p2)" "[[\"-\",$((LN+2)),$C,")$(echo "$o" | J 'j.approved.length==1&&j.approved[0].line=='$((LN+2))'?1:0')" "$o"
rm -f $T/www/a/$OA.html   # (a release brings its own apps' page)
cp $L $T/keep; page '' 'function put(é,k,h){é.innerHTML=ttDoc(h)}   // converted'; curl -s -D $T/h3 $U/ > $T/p3
ok "19. a release that converted it: the page gets nothing, its policy names no \"default\", even before rudolfd starts again" "$(no "$(cat $T/p3)" rudolfd-tt)$(no "$(cat $T/h3 $T/p3)" ' default')" "$(cat $T/h3)"
$T/api start; o=$(g tt/places); ok "20. ...and at its first start the approval is dropped, said in the health log" "$([ ! -e $L ] && echo 1 || echo 0)$(has "$o" '"approved":[]')$(grep -q 'is not in this release any more' $H && echo 1 || echo 0)" "$(ls $L 2>&1) $(tail -2 $H) $o"
page '' "$PL"; cp $T/keep $L; printf 'x\ty\n\t\t\t\n%s\t1\t2\t3\tEve\tElement innerHTML\t-\t1\tz\n' "$(printf '0%.0s' $(seq 64))" >> $L; curl -s $U/ > $T/p4
ok "21. a damaged list: its bad lines give nothing, its good one still counts" "$([ "$(sed -n 's/.*id="rudolfd-tt">\([^<]*\)<.*/\1/p' $T/p4)" = "$D" ] && echo 1 || echo 0)" "$(head -c 900 $T/p4)"
cp $T/keep $L; o=$(p "tt/remove?id=$ID"); l=$(g tt/places); curl -s -D $T/h5 $U/ > $T/p5
ok "22. removed with nothing asked: the page strict again, the place listed as refused again" "$(has "$o" '[200]')$(no "$(cat $T/h5 $T/p5)" ' default')$(echo "$l" | J 'j.approved.length==0&&j.refused.some(x=>x.id=="'$ID'")?1:0')" "$o $l"
o=$(curl -s -o /dev/null -w '%{http_code}' $U/api/tt/places)$(curl -s -o /dev/null -w '%{http_code}' -X POST "$U/api/tt/remove?id=$ID")$(g "tt/approve?id=$ID"); ok "23. without the token: refused; approve with GET: refused" "$(has "$o" '403403')$(has "$o" 'POST')" "$o"
mkdir -p $T/persist/etc/rudolf; for i in $(seq 16); do printf '%064d\t%d\t9\t1\tAnn\tElement innerHTML\t-\t3\tz\n' $i $i; done > $L; G=$(grant tt/approve Ann "$APW"); o=$(p "tt/approve?id=$ID" -H "X-Rudolf-Fresh: $G"); ok "24. at most 16 approvals" "$(has "$o" '[409]')$([ "$(wc -l < $L)" = 16 ] && echo 1 || echo 0)" "$o"
# (1.6.4, the review of item 5) the administrator a request names is only its own: cleared before every request's gate
ok "25. an earlier request's administrator never counts for the next (fresh_gate clears it first)" "$(awk '/^static int fresh_gate\(/{p=1} p&&/fresh_who\[0\] = 0;/{print 1; exit} p&&/fresh_entry\(r, p\)/{print 0; exit}' $HERE/../../sys/rudolfd-fresh.inc)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
