#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 14, item 1b): what rudolf-oauth reads of a browser's and a service's, fuzzed with ASan and UBSan for a bounded time
# (FUZZ_SECONDS, 40 by default, half of it with libFuzzer where clang has it). fuzz/oauth_fuzz.c also asserts: a code is only ever taken with the right
# method, Host, state and cookie. A step past the end put into the reader is shown to be found.   sh oauthfuzz165_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/oauthfuzz.XXXXXX); S=${FUZZ_SECONDS:-40}; trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | tail -c 1500)"; F=$((F+1)); fi; }
SAN="-fsanitize=address,undefined -fno-sanitize-recover=all -fno-omit-frame-pointer -g -O1 -w"; export ASAN_OPTIONS=detect_leaks=0:abort_on_error=0
gcc $SAN -DRF_DRIVER -o $T/fz $HERE/fuzz/oauth_fuzz.c -ldl -lpthread 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
$T/fz $((S / 2)) ${FUZZ_SEED:-} > $T/log 2>&1; r=$?; ok "1. $((S / 2)) s of its own mutations: requests, queries, JSON, tokens, id_tokens, permissions: no crash, no undefined behaviour, no code taken that should not be ($(tail -1 $T/log | cut -c1-40))" "$([ $r = 0 ] && grep -q '^Done' $T/log && echo 1)" "$(head -20 $T/log)"
if echo 'int LLVMFuzzerTestOneInput(const char*d,unsigned long n){return 0;}' > $T/p.c && clang -fsanitize=fuzzer $T/p.c -o $T/p 2>/dev/null; then
	clang $SAN -fsanitize=fuzzer -o $T/lf $HERE/fuzz/oauth_fuzz.c -ldl -lpthread 2>$T/cc || { cat $T/cc; echo "FAIL build (libFuzzer)"; exit 1; }
	mkdir $T/c; (cd $T && ./lf -max_total_time=$((S / 2)) -timeout=10 -max_len=9000 c > $T/log 2>&1); r=$?; ok "2. libFuzzer, $((S / 2)) s ($(grep -o 'Done [0-9]* runs' $T/log))" "$([ $r = 0 ] && echo 1)" "$(grep -m3 'ERROR\|runtime error\|SUMMARY\|Assert' $T/log)"
else echo "SKIP 2. no libFuzzer here"; fi
mkdir -p $T/iso/sys $T/iso/qt/host/fuzz; cp $HERE/../../sys/*.h $HERE/../../sys/rudolf-oauth.c $T/iso/sys/; cp $HERE/fuzz/oauth_fuzz.c $T/iso/qt/host/fuzz/
sed -i "s/for (p++; \*p != '\"'; p++) { if ((unsigned char)\*p < 0x20) return NULL;/for (p++; *p != '\"'; p++) {/" $T/iso/sys/rudolf-oauth.c; cmp -s $T/iso/sys/rudolf-oauth.c $HERE/../../sys/rudolf-oauth.c && echo "FAIL the mutation was not made"
gcc $SAN -DRF_DRIVER -o $T/fm $T/iso/qt/host/fuzz/oauth_fuzz.c -ldl -lpthread 2>/dev/null; $T/fm 20 > $T/log 2>&1; r=$?; ok "M. a string's end not looked for (its reader goes past the text): found" "$([ $r != 0 ] && grep -q 'AddressSanitizer\|runtime error' $T/log && echo 1)" "$r $(tail -3 $T/log)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
