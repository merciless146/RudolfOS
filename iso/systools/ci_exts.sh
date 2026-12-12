#!/bin/bash
# Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 19, item 1): the system extensions built with every release. Run by
# rudolf-release2.yml after ci_release.sh, in the same run and with the same keys, for the release it has just made: every
# extension whose recipe says "every_release": true (NVIDIA's driver) is built for that release's base (its ABI) and
# kernel, its kernel modules signed with the Secure Boot key ("modsign" in its recipe), the package signed with the release
# key, and listed with a signed list. They are published (by the workflow, not here) in the release ext-ABI16-KVER: one
# for each base and kernel, which the base's usr/share/rudolf/sysext-source names (its "%k" line, rpk.c). A release whose
# base and kernel are an earlier release's has its builds already: those are kept, and an extension is built again only
# when its recipe's version changed. A build that fails does not stop the release: it is written down (extensions.txt,
# published with the release) and said in its notes, and promoting it to stable is refused while computers on stable have
# the extension (rudolf-release2.yml's promote step).
#   bash ci_exts.sh LAYERS OUTDIR     LAYERS: the release's base.sfs and modules.sfs; OUTDIR: the .rpk files, index.txt,
#                                     index.sig and extensions.txt
# Environment: KEYFILE (the package key), MODSIGN_KEY and MODSIGN_CERT (the modules' key and certificate; unsigned modules
# without them: a check build only), SERIAL (the list's serial), REPO and GH_TOKEN (to read what the tag holds already;
# none: everything built), LINUX_SRC (the release's own built kernel tree, iso/work/linux, when ci_release.sh built one:
# NVIDIA's build then skips building the kernel again), EXT_NAMES (only these, for a check). GPL-2.0-or-later.
set -e
L=$1; O=$2; I=$(cd "$(dirname "$0")/.." && pwd)
[ -f "$L/base.sfs" ] && [ -f "$L/modules.sfs" ] && [ -n "$O" ] && [ -f "$KEYFILE" ] || { echo "usage: KEYFILE=... bash ci_exts.sh LAYERS OUTDIR"; exit 2; }
mkdir -p "$O"; O=$(cd "$O" && pwd); W=$(mktemp -d); trap 'sudo rm -rf "$W"' EXIT
rj() { python3 -c 'import json,sys;v=json.load(open(sys.argv[1])).get(sys.argv[2],"");print("1" if v is True else "" if v is False else v)' "$I/ext/$1/recipe.json" "$2"; }
# the release's base (the whole tree: mkext.sh leaves out what the base has) and kernel
sudo unsquashfs -q -d "$W/base" "$L/base.sfs" >/dev/null
ABI=$(head -1 "$W/base/usr/share/rudolf/base-abi" 2>/dev/null)
[ -n "$ABI" ] || { echo "ci_exts: the base has no usr/share/rudolf/base-abi"; exit 1; }
KV=$(unsquashfs -l "$L/modules.sfs" 2>/dev/null | sed -n 's#^squashfs-root/\(usr/\)\{0,1\}lib/modules/\([^/]*\)$#\2#p' | head -1)
[ -n "$KV" ] || { echo "ci_exts: no kernel in modules.sfs"; exit 1; }
TAG=ext-$(echo "$ABI" | cut -c1-16)-$KV
grep -q '%k' "$W/base/usr/share/rudolf/sysext-source" 2>/dev/null || echo "::warning title=sysext-source::this base's sysext-source has no %k line: computers on it look in ext-ABI16 only"
NAMES=$EXT_NAMES; if [ -z "$NAMES" ]; then for r in "$I"/ext/*/recipe.json; do n=$(basename "$(dirname "$r")"); if [ "$(rj "$n" every_release)" = 1 ]; then NAMES="$NAMES $n"; fi; done; fi
{ echo "# Rudolf OS system extensions built with release ${SERIAL:-?} (docs/plan-1.6.3.md Part 19): NAME VERSION and how"
  echo "tag $TAG"; echo "base $ABI"; echo "kernel $KV"; } > "$O/extensions.txt"
# what the tag holds already (its signed list is only read here to see the versions: every computer checks it itself)
: > "$W/had"
if [ -n "$REPO" ] && [ -n "$GH_TOKEN" ] && gh release view "$TAG" --repo "$REPO" >/dev/null 2>&1; then
	gh release download "$TAG" --repo "$REPO" -D "$W/old" -p index.txt >/dev/null 2>&1 && awk -F'\t' '$1=="P"{print $2" "$3}' "$W/old/index.txt" > "$W/had"
	# (every package there stays listed, those built by hand with extensions.yml too; one built again replaces its file)
	gh release download "$TAG" --repo "$REPO" -D "$O" -p '*.rpk' --clobber >/dev/null 2>&1 || true
fi
mkdir -p "$W/debs"; F=0
for n in $NAMES; do
	v=$(rj "$n" version)
	if grep -qx "$n $v" "$W/had" && [ -f "$O/$n.rpk" ]; then
		echo "kept $n $v" >> "$O/extensions.txt"; echo "$n $v: built for $TAG already"; continue; fi
	K=; [ "$(rj "$n" kernel)" = 1 ] && K=$KV; MS=; [ "$(rj "$n" modsign)" = 1 ] && MS=1
	if [ -n "$MS" ] && { [ -z "$MODSIGN_KEY" ] || [ -z "$MODSIGN_CERT" ]; }; then echo "::warning title=$n::its kernel modules are NOT signed (no MODSIGN_KEY): a check build"; fi
	S=$(date +%s)
	if KVER=$K MODULES_SFS=$L/modules.sfs MODSIGN_KEY=${MS:+$MODSIGN_KEY} MODSIGN_CERT=${MS:+$MODSIGN_CERT} \
		sh "$I/systools/mkext.sh" "$n" "$W/base" "$KEYFILE" "$O" "$W/debs" > "$W/$n.log" 2>&1; then
		cat "$W/$n.log"
		echo "built $n $v $(stat -c %s "$O/$n.rpk") $(( $(date +%s) - S ))s" >> "$O/extensions.txt"
	else F=1; cat "$W/$n.log"
		why=$(grep -v '^ *$' "$W/$n.log" | tail -1 | tr -d '\t\r' | cut -c1-200)
		echo "failed $n $v $why" >> "$O/extensions.txt"; echo "::error title=System extension $n::not built for $TAG: $why"; fi
done
# the signed list: everything for this base and kernel (the kept and the new), as computers read it
ls "$O"/*.rpk >/dev/null 2>&1 && python3 "$I/pkgtools/rpk-tool.py" index "$O" --key "$KEYFILE" --serial "${SERIAL:-$(date -u +%Y%m%d%H)}"
cat "$O/extensions.txt"
echo "tag=$TAG" >> "${GITHUB_OUTPUT:-/dev/null}"; echo "failed=$F" >> "${GITHUB_OUTPUT:-/dev/null}"
exit 0
