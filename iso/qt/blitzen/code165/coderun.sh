#!/bin/bash
# coderun.sh DIR NAME MODEL.gguf CONTEXT [ID...]: one model does the jobs of Part 30's step 2, on the PROCESSOR. DIR/trees from tree.py make.
#   ENGINE=folder of llama-server   THREADS=6   EXTRA="more words for llama-server"
# Everything runs in one bwrap: no network but its own loopback, no home, no /dev/dri, the trees read only. The engine is a copy WITHOUT its
# graphics card part: llama.cpp takes a card it finds by itself (2027-01-02: the Asus went down as the first try began with that part there).
set -eu; H=$(cd "$(dirname "$0")" && pwd); D=$(cd "$1" && pwd); N=$2; M=$(readlink -f "$3"); C=$4; shift 4
O=$D/out/$N; mkdir -p "$O" "$D/seen" "$D/engine-cpu"; cp -an "$ENGINE"/. "$D/engine-cpu/"; find "$D/engine-cpu" -name 'libggml-vulkan*' -delete; find "$D/engine-cpu" -name 'libggml-rpc*' -delete
python3 -B - "$H" "$D/seen/asks.json" <<'P'
import json, sys; sys.path.insert(0, sys.argv[1]); from jobs import JOBS
json.dump([{k: j[k] for k in ('id', 'kind', 'ask')} for j in JOBS], open(sys.argv[2], 'w'))
P
cp "$H/coder.py" "$D/seen/coder.py"
exec nice -n 10 bwrap --unshare-all --die-with-parent --new-session --clearenv --setenv PATH /usr/bin:/bin --ro-bind /usr /usr --symlink usr/bin /bin --symlink usr/lib /lib --symlink usr/lib64 /lib64 \
 --proc /proc --dev /dev --tmpfs /tmp --ro-bind "$D/trees" /trees --ro-bind "$D/seen" /seen --ro-bind "$D/engine-cpu" /engine --ro-bind "$M" /model.gguf --bind "$O" /out --chdir /tmp \
 --setenv LD_LIBRARY_PATH /engine --setenv C "$C" --setenv T "${THREADS:-6}" --setenv X "${EXTRA:-}" -- /bin/bash -c '
 [ ! -e /dev/dri ] || exit 9
 /engine/llama-server -m /model.gguf -c $C -np 1 -t $T -tb $T -ngl 0 --jinja --host 127.0.0.1 --port 8640 --cache-ram 0 $X > /out/engine.log 2>&1 & P=$!
 for i in $(seq 600); do python3 -c "import urllib.request as u;u.urlopen(\"http://127.0.0.1:8640/health\",timeout=2)" 2>/dev/null && break; kill -0 $P || { tail -5 /out/engine.log; exit 8; }; timeout 1 tail -f /dev/null; done
 python3 -I /seen/coder.py /trees /seen/asks.json /out $C "$@"; grep -E "VmHWM|RssAnon|RssFile" /proc/$P/status | tr "\n" " " | tee -a /out/memory.txt; echo; kill $P; wait' x "$@"
