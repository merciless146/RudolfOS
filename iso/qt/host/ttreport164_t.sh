#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 1, item 1): Trusted Types' reports in rudolfd's csp/report (rudolfd-csp.inc's tt_report), compiled
# from rudolfd.c itself (fixtures/cspapi.c), in a private mount namespace with its own /run. Trusted Types is reported only, and the
# page has many places still to convert: each PLACE is listed once in tt-reports.log (the directive, the file's name with its line
# and column, the sink's name), never what was written (a document's text can be in the sample, after its "|"), kept apart from the
# enforced policy's reports so they never crowd them out (their own count, not the 60 a minute); GET gives numbers only; and, read
# in rudolfd.c, the page's reply carries CSP_TT as Content-Security-Policy-Report-Only beside the enforced policy, unchanged.
# Needs root (a mount namespace) and zlib's headers.   sudo sh ttreport164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$TT_INNER" ] && exec env TT_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); D=$HERE/../../sys/rudolfd.c; T=$(mktemp -d /tmp/tt164.XXXXXX); trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 700)"; F=$((F+1)); fi; }
gcc -O1 -w ${ZINC:+-I$ZINC} -o $T/api $HERE/fixtures/cspapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
mount -t tmpfs none /run; mkdir -p /run/rudolf; L=/run/rudolf/tt-reports.log; C=/run/rudolf/csp-reports.log
# (as Chromium sends them: report-uri's one report, report-to's array)
rep() { printf '{"csp-report":{"document-uri":"http://127.0.0.1:8080/","violated-directive":"%s","effective-directive":"%s","disposition":"report","blocked-uri":"trusted-types-sink","source-file":"http://127.0.0.1:8080/%s","line-number":%s,"column-number":%s,"status-code":200,"script-sample":"%s"}}' "$1" "$1" "$2" "$3" "$4" "$5"; }
rep require-trusted-types-for '' 1200 34 "Element innerHTML|<p>Ann\\u0027s letter: my bank PIN is 4471</p>" > $T/r1
o=$($T/api post $T/r1)
ok "1. a Trusted Types report: one line (the directive, the page's line and column, the sink's name); nothing of what was written; not in the enforced policy's log" "$(echo "$o" | grep -q 200 && echo 1)$([ "$(wc -l < $L)" = 1 ] && echo 1)$(grep -q '	require-trusted-types-for	-:1200:34	Element innerHTML$' $L && echo 1 || echo 0)$(grep -q 'Ann\|PIN\|4471\|<p>' $L && echo 0 || echo 1)$([ -s $C ] && echo 0 || echo 1)" "$o $(cat $L)"
for i in 1 2 3 4 5; do $T/api post $T/r1 >/dev/null; done
ok "2. the same place reported again: still one line" "$([ "$(wc -l < $L)" = 1 ] && echo 1)" "$(cat $L)"
rep require-trusted-types-for 'a/abc123.js?v=1' 7 9 "HTMLScriptElement src|/a/x.js" > $T/r2; $T/api post $T/r2 >/dev/null
rep trusted-types '' 50 3 "evil" > $T/r3; $T/api post $T/r3 >/dev/null
rep require-trusted-types-for '' 60 1 "<img src=x onerror=alert(1)> no bar here" > $T/r4; $T/api post $T/r4 >/dev/null
ok "3. another place (a lazy file: its name, no query), a policy not on the list (its name) and a sample without a sink's name (nothing of it kept)" "$([ "$(wc -l < $L)" = 4 ] && echo 1)$(grep -q '	require-trusted-types-for	abc123.js:7:9	HTMLScriptElement src$' $L && echo 1 || echo 0)$(grep -q '	trusted-types	-:50:3	evil$' $L && echo 1 || echo 0)$(grep -q '	-:60:1	-$' $L && echo 1 || echo 0)$(grep -q 'onerror' $L && echo 0 || echo 1)" "$(cat $L)"
# report-to's array: 64 Trusted Types reports of new places, then a report of the enforced policy in the same body
{ printf '['; for i in $(seq 63); do printf '{"type":"csp-violation","body":{"effectiveDirective":"require-trusted-types-for","blockedURL":"trusted-types-sink","sourceFile":"http://127.0.0.1:8080/","lineNumber":%s,"columnNumber":1,"sample":"Element insertAdjacentHTML|x","disposition":"report"}},' $((2000+i)); done
  printf '{"type":"csp-violation","body":{"effectiveDirective":"script-src-elem","blockedURL":"inline","sourceFile":"http://127.0.0.1:8080/","lineNumber":5,"sample":"x()","disposition":"enforce"}}]'; } > $T/r5
$T/api post $T/r5 >/dev/null
ok "4. report-to's array of 64: each Trusted Types place listed, and the enforced policy's report in it still logged in its own log" "$([ "$(wc -l < $L)" = 67 ] && echo 1)$(grep -q '	script-src-elem	inline	-:5:0	x()$' $C && echo 1 || echo 0)" "$(wc -l < $L) $(cat $C)"
# many Trusted Types reports do not use the enforced policy's 60 a minute
for i in $(seq 80); do $T/api post $T/r2 >/dev/null; done
printf '{"csp-report":{"effective-directive":"img-src","blocked-uri":"https://t.example/p.gif","source-file":"http://127.0.0.1:8080/","line-number":9}}' > $T/r6; $T/api post $T/r6 >/dev/null
o=$($T/api get)
ok "5. 80 more Trusted Types reports: the enforced policy's next report is still logged, none of its dropped" "$(grep -q '	img-src	https://t.example	' $C && echo 1 || echo 0)$(echo "$o" | grep -q '"count":2,"dropped":0,' && echo 1 || echo 0)" "$o $(cat $C)"
ok "6. GET csp/report: numbers only, Trusted Types' reports and places counted" "$(echo "$o" | grep -q '200 OK|{"ok":true,"count":[0-9]*,"dropped":[0-9]*,"tt":[0-9]*,"ttPlaces":67}$' && echo 1 || echo 0)$(echo "$o" | grep -q '"tt":152,' && echo 1 || echo 0)" "$o"
# the list stays under 64 KB, however many places
for k in $(seq 30); do { printf '['; for i in $(seq 64); do printf '{"type":"csp-violation","body":{"effectiveDirective":"require-trusted-types-for","sourceFile":"http://127.0.0.1:8080/a/long-name-of-a-lazy-file.js","lineNumber":%s,"columnNumber":%s,"sample":"Element innerHTML|x"}}%s' $((k*100+i)) $i "$([ $i = 64 ] || echo ,)"; done; printf ']'; } > $T/r7; $T/api post $T/r7 >/dev/null; done
ok "7. 1,920 more places: the list kept to 64 KB" "$([ "$(stat -c %s $L)" -le 65536 ] && echo 1)$([ "$(wc -l < $L)" -gt 900 ] && echo 1)" "$(stat -c %s $L) $(wc -l < $L)"
ok "8. rudolfd.c: CSP_TT is require-trusted-types-for 'script' and the three policies, sent as Report-Only beside the enforced policy" "$(grep -q "#define CSP_TT \"require-trusted-types-for 'script'; trusted-types rudolf-doc rudolf-ui rudolf-url\"" $D && echo 1 || echo 0)$(grep -q '"Content-Security-Policy: " CSP_SCRIPT "%s; " CSP_REST "; report-uri /api/csp/report; report-to rudolf-csp' $D && grep -q '"Content-Security-Policy-Report-Only: " CSP_TT "; report-uri /api/csp/report; report-to rudolf-csp' $D && echo 1 || echo 0)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
