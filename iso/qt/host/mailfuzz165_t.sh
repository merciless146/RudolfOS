#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 12, item 8): what rudolf-mail reads of a mail server's, fuzzed with ASan and UBSan for a bounded time (FUZZ_SECONDS, 40 by
# default, half of it with libFuzzer where clang has it; fuzz/mail_fuzz.c). Three steps past an end put into the readers are shown to be found.   sh mailfuzz165_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/mailfuzz.XXXXXX); S=${FUZZ_SECONDS:-40}; trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | tail -c 1500)"; F=$((F+1)); fi; }
SAN="-fsanitize=address,undefined -fno-sanitize-recover=all -fno-omit-frame-pointer -g -O1 -w"; export ASAN_OPTIONS=detect_leaks=0:abort_on_error=0
gcc $SAN -DMF_DRIVER -o $T/fz $HERE/fuzz/mail_fuzz.c -lssl -lcrypto 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
$T/fz $((S / 2)) ${FUZZ_SEED:-} > $T/log 2>&1; r=$?; ok "1. $((S / 2)) s of its own mutations: folders, lists, messages, searches, sign-ins, sending: no crash, no undefined behaviour, only whole JSON said ($(tail -1 $T/log | cut -c1-40))" "$([ $r = 0 ] && grep -q '^Done' $T/log && echo 1)" "$(head -30 $T/log)"
if echo 'int LLVMFuzzerTestOneInput(const char*d,unsigned long n){return 0;}' > $T/p.c && clang -fsanitize=fuzzer $T/p.c -o $T/p 2>/dev/null; then
	clang $SAN -fsanitize=fuzzer -o $T/lf $HERE/fuzz/mail_fuzz.c -lssl -lcrypto 2>$T/cc || { cat $T/cc; echo "FAIL build (libFuzzer)"; exit 1; }
	mkdir $T/c; (cd $T && ./lf -max_total_time=$((S / 2)) -timeout=10 -max_len=6000 c > $T/log 2>&1); r=$?; ok "2. libFuzzer, $((S / 2)) s ($(grep -o 'Done [0-9]* runs' $T/log))" "$([ $r = 0 ] && echo 1)" "$(grep -m3 'ERROR\|runtime error\|SUMMARY\|Assert' $T/log)"
else echo "SKIP 2. no libFuzzer here"; fi
mkdir -p $T/iso/sys $T/iso/qt/host/fuzz; cp $HERE/../../sys/*.h $T/iso/sys/; cp $HERE/fuzz/mail_fuzz.c $T/iso/qt/host/fuzz/
# mut NAME FROM TO: the source with FROM (there once) made TO
mut() { python3 - "$HERE/../../sys/rudolf-mail.c" $T/iso/sys/rudolf-mail.c "$2" "$3" <<'P' || { ok "M. $1: its place is in the source once" 0; return; }
import sys; s = open(sys.argv[1]).read(); sys.exit(1) if s.count(sys.argv[3]) != 1 else open(sys.argv[2], 'w').write(s.replace(sys.argv[3], sys.argv[4]))
P
	gcc $SAN -DMF_DRIVER -o $T/fm $T/iso/qt/host/fuzz/mail_fuzz.c -lssl -lcrypto 2>/dev/null; timeout 60 $T/fm 20 > $T/log 2>&1; r=$?; ok "M. $1: found" "$([ $r != 0 ] && grep -q 'AddressSanitizer\|runtime error\|Assertion' $T/log && echo 1)" "$r $(tail -3 $T/log)"; }
mut "a literal longer than the answer it is in, believed" ' || (size_t)(c->e - c->p) - h < v' ''
mut "a step past the end after a backslash" 'c->p++; } if (c->p < c->e) c->p++; }' 'c->p++; } c->p++; }'
mut "a server's text said as it came" 'if (!l || hides(v)) {' 'if (!l) {'
echo "$((N-F))/$N passed"; [ $F = 0 ]
