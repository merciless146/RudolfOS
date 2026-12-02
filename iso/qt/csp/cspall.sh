#!/bin/sh
# 1.6.3 (Part 20, item 3a): every Chromium page test (iso/qt/shell2/*_t.js) with the strict policy reported (cspwatch.js),
# its reports collected (cspcollect.js) and summed (cspsum.py). A test's own result is said but does not stop the run.
#   sh cspall.sh OUTDIR [TEST.js...]     (NODE_PATH with playwright; the page built first: desktop/build19.py)
H=$(cd "$(dirname "$0")" && pwd); S=$H/../shell2; O=${1:?OUTDIR}; shift; mkdir -p "$O"; : > "$O/reports.jsonl"; : > "$O/tests.txt"
node "$H/cspcollect.js" "$O/reports.jsonl" ${CSPWATCH_PORT:-8699} & C=$!; trap 'kill $C 2>/dev/null' EXIT
timeout 1 tail -f /dev/null   # (the collector up)
L=${*:-$(cd "$S" && ls *_t.js)}
for t in $L; do t=$(basename "$t"); s=$(date +%s)
	NODE_OPTIONS="--require $H/cspwatch.js" timeout ${CSPALL_TIMEOUT:-900} node "$S/$t" > "$O/$t.log" 2>&1; r=$?
	echo "$t	rc=$r	$(( $(date +%s) - s ))s	$(tail -1 "$O/$t.log" | cut -c1-60)" | tee -a "$O/tests.txt"
done
python3 "$H/cspsum.py" "$O/reports.jsonl" --md > "$O/summary.md"; tail -1 "$O/summary.md"
