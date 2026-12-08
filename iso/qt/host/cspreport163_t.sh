#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 20, item 3a): rudolfd's csp/report (rudolfd-csp.inc), compiled from rudolfd.c itself
# (fixtures/cspapi.c), in a private mount namespace with its own /run: a report as report-uri sends it and as report-to sends
# it (several in one body), each logged as one line of what may be logged (the directive, the address's origin and never its
# path, the file's name, line and column, 40 characters of the sample), made printable (a report carrying HTML, quotes,
# backslashes and new lines cannot add a line or markup); at most 60 a minute (the rest only counted); GET gives numbers only;
# and, read in rudolfd.c: the only request taken without the token is POST /api/csp/report, still from the desktop only (the
# peer check), and the page's reply carries the strict policy, enforced since item 3d, with its report address.
# Needs root (a mount namespace) and zlib's headers.   sudo sh cspreport163_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$CSP_INNER" ] && exec env CSP_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); D=$HERE/../../sys/rudolfd.c; T=$(mktemp -d /tmp/csp163.XXXXXX); trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 700)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
gcc -O1 -w ${ZINC:+-I$ZINC} -o $T/api $HERE/fixtures/cspapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
mount -t tmpfs none /run; mkdir -p /run/rudolf; L=/run/rudolf/csp-reports.log
printf '{"csp-report":{"document-uri":"http://127.0.0.1:8080/","effective-directive":"script-src-attr","blocked-uri":"inline","source-file":"http://127.0.0.1:8080/a/abc.js?v=1","line-number":12,"column-number":7,"script-sample":"go(this.dataset.u);return false"}}' > $T/r1
o=$($T/api post $T/r1)
ok "1. a report as report-uri sends it: 200, one line (directive, blocked, the file's name with its line and column, the sample)" "$(has "$o" '200')$([ "$(wc -l < $L)" = 1 ] && echo 1)$(grep -q '	script-src-attr	inline	abc.js:12:7	go(this.dataset.u);return false$' $L && echo 1)" "$o $(cat $L)"
printf '[{"type":"csp-violation","body":{"effectiveDirective":"img-src","blockedURL":"https://tracker.example/pixel.gif?who=ann&doc=letter","sourceFile":"http://127.0.0.1:8080/","lineNumber":3}},{"type":"csp-violation","body":{"effectiveDirective":"script-src-elem","blockedURL":"inline","lineNumber":832,"sample":"window.RUDOLFD={token:"}}]' > $T/r2
$T/api post $T/r2 >/dev/null
ok "2. report-to's array: each report one line; an address kept to its origin (no path, no query)" "$([ "$(wc -l < $L)" = 3 ] && echo 1)$(grep -q '	img-src	https://tracker.example	' $L && echo 1)$(grep -q 'pixel\|who=ann' $L && echo 0 || echo 1)$(grep -q '	script-src-elem	inline	-:832:0	' $L && echo 1)" "$(cat $L)"
printf '{"csp-report":{"effective-directive":"script-src-elem\\n<img src=x onerror=alert(1)>","blocked-uri":"inline\\"><script>alert(2)</script>","source-file":"x\\r\\nINJECTED\\tLINE","script-sample":"%s"}}' "$(head -c 3000 /dev/zero | tr '\0' 'A')" > $T/r3
$T/api post $T/r3 >/dev/null; last=$(tail -1 $L)
nf=$(printf '%s' "$last" | awk -F'\t' '{print NF}'); s5=$(printf '%s' "$last" | cut -f5)
ok "3. a report carrying HTML, quotes, new lines and tabs: one line, five fields, no quote, the sample cut to 40" "$([ "$(wc -l < $L)" = 4 ] && echo 1)$([ "$nf" = 5 ] && echo 1)$(has "$last" '"' | tr 01 10)$([ ${#s5} -le 40 ] && echo 1)$(grep -c '^INJECTED' $L | grep -qx 0 && echo 1)" "$last"
for i in $(seq 70); do $T/api post $T/r1 >/dev/null; done
n=$(wc -l < $L); o=$($T/api get)
ok "4. at most 60 logged in a minute; the rest counted as dropped" "$([ "$n" -le 61 ] && echo 1)$(has "$o" '"dropped":')$(echo "$o" | grep -q '"dropped":[1-9]' && echo 1)" "$n lines; $o"
ok "5. GET csp/report: numbers only (1.6.4: and Trusted Types' two counts)" "$(echo "$o" | grep -q '200 OK|{"ok":true,"count":[0-9]*,"dropped":[0-9]*,"tt":[0-9]*,"ttPlaces":[0-9]*}$' && echo 1)" "$o"
ok "6. rudolfd.c: the only request without the token is POST /api/csp/report, and it is checked as the desktop's (peer check)" "$(awk '/strcmp\(r.path, "\/api\/csp\/report"\) && !strcmp\(r.method, "POST"\)/{f=NR} f && NR<=f+2 && /peer_desktop\(fd\)/{p=1} END{print p?1:0}' $D)"
ok "7. the page's reply (1.6.3 item 3d): the strict policy ENFORCED as Content-Security-Policy (with the page's own scripts' hashes), its reports to /api/csp/report" "$(grep -q '"Content-Security-Policy: " CSP_SCRIPT "%s; " CSP_REST "; report-uri /api/csp/report; report-to rudolf-csp' $D && grep -q "#define CSP_SCRIPT \"script-src 'self' 'wasm-unsafe-eval' blob:\"" $D && grep -q "#define CSP_REST \"object-src 'none'; base-uri 'self'; frame-ancestors 'none'; \"" $D && echo 1)"
# (1.6.4 Part 1: the one Report-Only header beside it is Trusted Types' (CSP_TT), which adds a wall and loosens nothing: ttreport164_t.sh)
ok "8. ...and no 'unsafe-inline' or 'unsafe-eval' left in rudolfd.c, no Report-Only policy beside it but Trusted Types'" "$(grep -q "'unsafe-inline'\|'unsafe-eval'" $D || echo 1)$([ "$(grep -c '"Content-Security-Policy-Report-Only' $D)" = 1 ] && grep -q '"Content-Security-Policy-Report-Only: " CSP_TT "; report-uri /api/csp/report; report-to rudolf-csp' $D && echo 1 || echo 0)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
