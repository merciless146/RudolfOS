#!/bin/bash
# 1.6.4 (docs/plan-1.6.4.md, "Blitzen, assessed (track B2)"): Blitzen's evaluation, end to end, as it runs on Rudolf OS.
#   run-eval.sh RESULTS.json [id,id,...]
# 1. the model engine: llama.cpp's llama-server built by iso/systools/mkllama.sh (the pinned tag, the disc's flags), or
#    $LLAMA_SERVER when one is already built;
# 2. the model: Rudolf OS's own, from the signed list of the blitzen-1 release (rudolf-ai's DEFAULT_URL): the list's
#    signature checked against iso/trusted-keys.txt and the file against the list's SHA-256, as rudolf-ai download does
#    ($BLZ_MODEL: a file already checked);
# 3. what Blitzen looks things up in: rudolf-know built from iso/sys/rudolf-know.c, with this checkout's source archive (as
#    ci_release.sh makes it: desktop iso libs docs) under a stand-in release list signed by a key made for the run and thrown
#    away (test keys only), and the case's logs as the system's logs;
# 4. the engine started with rudolf-ai's own arguments (rudolf-ai engine-args: -c 8192 -n 1536, q8_0 K cache, --jinja),
#    the threads $THREADS (default 4, as rudolf-ai), on 127.0.0.1:$LLPORT with a random key, stopped at the end (only the one started here);
# 5. node run.js (the page in Chromium: $CHROME, or Playwright's), then score.py.
# Env: CASES (the cases' file; default cases.json here, scored by score.py), SHARD=k/n (every n-th case from the k-th), PORT (the stand-in rudolfd, 8600 and up), WORK (default: a new temp folder).
#      LANGS=1: the cases are langrun.py's, one language's tasks (1.6.5, Part 23, item 1).
# GPL-2.0-or-later.
set -e
OUT=$(realpath -m "$1"); ONLY=$2; [ -n "$OUT" ] || { echo "usage: $0 RESULTS.json [ids]"; exit 1; }
H=$(cd "$(dirname "$0")" && pwd); I=$(cd "$H/../../.." && pwd); R=$(cd "$I/.." && pwd)
W=${WORK:-$(mktemp -d /tmp/blzeval.XXXXXX)}; mkdir -p "$W"; LLPORT=${LLPORT:-8099}; PORT=${PORT:-8600}
# 1. the engine
if [ -z "$LLAMA_SERVER" ]; then bash "$I/systools/mkllama.sh" >/dev/null; LLAMA_SERVER=$I/src/llama-build/bin/llama-server; fi
[ -x "$LLAMA_SERVER" ] || { echo "no llama-server"; exit 1; }
# 2. the model, from the signed list
if [ -z "$BLZ_MODEL" ]; then
	U=$(sed -n 's/^#define DEFAULT_URL "\(.*\)"/\1/p' "$I/sys/rudolf-ai.c")
	curl -fsSL -o "$W/blitzen.txt" "$U/blitzen.txt"; curl -fsSL -o "$W/blitzen.txt.sig" "$U/blitzen.txt.sig"
	python3 - "$W/blitzen.txt" "$W/blitzen.txt.sig" "$I/trusted-keys.txt" <<'PY'
import sys, base64
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
m = open(sys.argv[1], 'rb').read(); s = open(sys.argv[2], 'rb').read(); ok = False
for l in open(sys.argv[3]):
    l = l.strip()
    if not l or l.startswith('#'): continue
    try: Ed25519PublicKey.from_public_bytes(base64.b64decode(l.split()[0])).verify(s, m); ok = True
    except Exception: pass
sys.exit(0 if ok else 'the model list is not signed by a trusted key')
PY
	F=$(sed -n 's/^file //p' "$W/blitzen.txt"); SHA=$(sed -n 's/^sha256 //p' "$W/blitzen.txt")
	case "$F" in *[!A-Za-z0-9._-]*|'') echo "bad file name in the list"; exit 1;; esac
	curl -fsSL --retry 3 -o "$W/$F" "$U/$F"
	[ "$(sha256sum "$W/$F" | cut -c1-64)" = "$SHA" ] || { echo "the model does not match its list"; exit 1; }
	BLZ_MODEL=$W/$F; echo "model: $(sed -n 's/^model //p' "$W/blitzen.txt") ($F, SHA-256 checked against the signed list)"
fi
# 3. rudolf-know and the source archive
gcc -O2 -w -o "$W/rk" "$I/sys/rudolf-know.c" -lcrypto -ldl -lm
gcc -O2 -w -o "$W/rai" "$I/sys/rudolf-ai.c" -lcrypto -ldl
mkdir -p "$W/kd" "$W/sys/a" "$W/klogs"; echo "session: desktop ready" > "$W/klogs/session.log"
git -C "$R" archive --format=tar --prefix=rudolf-os-9999/ HEAD desktop iso libs docs LICENSE README.md CHANGELOG.md | xz -T0 -6 > "$W/source.tar.xz"
python3 - "$W" <<'PY'
import sys, hashlib, base64
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives import serialization as s
w = sys.argv[1]; k = Ed25519PrivateKey.generate()   # a test key made for this run only, never kept
open(w + '/keys', 'w').write(base64.b64encode(k.public_key().public_bytes(s.Encoding.Raw, s.PublicFormat.Raw)).decode() + '\n')
d = open(w + '/source.tar.xz', 'rb').read()
m = f'rudolf-system 1\nserial 9999\nS\tsource\t{len(d)}\t{hashlib.sha256(d).hexdigest()}\thttps://example.invalid/source.tar.xz\n'.encode()
open(w + '/sys/a/manifest.txt', 'wb').write(m); open(w + '/sys/a/manifest.sig', 'wb').write(k.sign(m))
PY
RUDOLF_KNOW_DIR=$W/kd RUDOLF_KNOW_LOGS=$W/klogs RUDOLF_KNOW_KEYS=$W/keys RUDOLF_KNOW_SYSD=$W/sys RUDOLF_KNOW_SLOT=a RUDOLF_KNOW_SOURCE_FILE=$W/source.tar.xz "$W/rk" build --source
rm -f "$W/keys" "$W/source.tar.xz"
# (1.6.5 Part 23: a measure of the languages ($LANGS set) first makes sure no answer is in what was just kept; $LANGS=look: only that)
[ -z "$LANGS" ] || python3 "$H/langlook.py" "$W/rk" "$W/kd"
[ "$LANGS" != look ] || exit 0
# 4. the engine, with rudolf-ai's own arguments
KEY=$(head -c 18 /dev/urandom | od -An -tx1 | tr -d ' \n')
mapfile -t A < <("$W/rai" engine-args); TH=${THREADS:-4}   # (rudolf-ai's own default, blitzen.conf threads=)
for i in "${!A[@]}"; do case "${A[$i]}" in MODEL) A[$i]=$BLZ_MODEL;; PORT) A[$i]=$LLPORT;; CTX) A[$i]=8192;; THREADS) A[$i]=$TH;; esac; done
echo "engine: ${A[*]}"
! curl -s "127.0.0.1:$LLPORT/health" >/dev/null || { echo "port $LLPORT is in use"; exit 1; }
LLAMA_API_KEY=$KEY "$LLAMA_SERVER" "${A[@]:1}" > "$W/engine.log" 2>&1 & EP=$!
trap 'kill $EP 2>/dev/null' EXIT
for i in $(seq 1 240); do curl -s "127.0.0.1:$LLPORT/health" | grep -q '"ok"' && break; kill -0 $EP 2>/dev/null || { tail -20 "$W/engine.log"; exit 1; }; timeout 1 tail -f /dev/null || true; done
kill -0 $EP 2>/dev/null || { tail -20 "$W/engine.log"; exit 1; }
# 5. the page, then the score
export LLAMA=127.0.0.1:$LLPORT LLAMA_KEY=$KEY RK=$W/rk KD=$W/kd KLOGS=$W/klogs PORT=$PORT   # (exported: on a line of their own they reached no program; $CASES: another set asked the same way, as .github/blitzen-dev/tasks.json, which has its own scorer)
node "$H/run.js" "${CASES:-$H/cases.json}" "$OUT" "$ONLY"
[ -n "$CASES" ] || python3 "$H/score.py" "$H/cases.json" "$OUT"
