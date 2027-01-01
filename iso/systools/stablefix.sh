#!/bin/sh
# 1.6.5 (the owner, 2026-12-26): a repair of the stable release while main is
# already the next version. The release workflow runs from main alone, with main's keys; what it builds then is stable's own source,
# a commit of main's history, with patches that are files on main: iso/stable-fix/VERSION/BASE (the commit) and *.patch (git format-patch).
# So nothing is built or signed that was not merged into main. The workflow copies this script out of the tree and runs it BEFORE any
# key is on the disk.
#   stablefix.sh tree VERSION OUT    the working tree made stable's source with its patches; OUT: version, base and tree (source.txt)
#   stablefix.sh promote SERIAL      which list holds this release: "beta", or "fix" (the tree made as it was built); refused when neither does,
#                                    when it is not newer than stable, or when the patches are no longer those it was built from
#   stablefix.sh check VERSION       the same checks as tree, in a copy; the working tree is not touched
# PAGES: the ref of the release lists (origin/gh-pages). GPL-2.0-or-later.
set -e
PAGES=${PAGES:-origin/gh-pages}
no() { echo "::error title=Stable repair::$*" >&2; exit 1; }
f() { git show "$PAGES:$1/manifest.txt" 2>/dev/null | sed -n "s/^$2 //p"; }
cd "$(git rev-parse --show-toplevel)"
# what a repair may never change: what signs, builds or starts the system, the keys it trusts, and its version; nor the built page (megabytes nobody
# can read: made here, below, from the desktop's own source)
never='^(\.github/|iso/systools/|iso/boot/|iso/initramfs|iso/kconfig\.sh$|iso/kpatches/|iso/trusted-keys\.txt$|iso/firmware|iso/VERSION$|iso/stable-fix/|iso/www/(index\.html$|a/)|iso/sys/rudolf-(update|verity|kexec|unlock)\.c$|iso/sys/origin\.h$|iso/build_iso\.sh$|AGENTS\.md$|CLAUDE\.md$)'
prep() { # VERSION: checked, and its patches copied out of the tree (P), BASE read
	V=$1; echo "$V" | grep -Eqx '[0-9]+\.[0-9]+\.[0-9]+' || no "a version such as 1.6.4 is needed, not \"$V\""
	D=iso/stable-fix/$V; git cat-file -e "HEAD:$D/BASE" 2>/dev/null || no "main has no repair for $V ($D/BASE)"
	BASE=$(git show "HEAD:$D/BASE" | grep -v '^#' | head -1 | tr -d ' \r'); echo "$BASE" | grep -Eqx '[0-9a-f]{40}' || no "$D/BASE is not a whole commit number"
	git cat-file -e "$BASE^{commit}" 2>/dev/null || no "the commit $BASE is not here (the whole history is needed)"
	git merge-base --is-ancestor "$BASE" HEAD || no "$BASE was never in main"
	[ "$(git show "$BASE:iso/VERSION" | tr -d ' \r\n')" = "$V" ] || no "$BASE is not version $V"
	case "$(f stable version)" in "$V"|"$V".*) ;; *) no "stable is $(f stable version), not $V: it needs no repair";; esac
	P=$(mktemp -d); n=0
	for p in $(git ls-tree --name-only "HEAD:$D" | grep '\.patch$' | LC_ALL=C sort); do echo "$p" | grep -Eqx '[0-9A-Za-z._-]+' || no "$p: a plain file name is needed"
		git show "HEAD:$D/$p" > "$P/$p"; n=$((n + 1))
		# (every name a patch speaks of: changed, made, deleted, renamed from and to)
		git apply --numstat -z "$P/$p" >/dev/null 2>&1 || no "$p cannot be read as a patch"
		{ grep -aE '^(diff --git |rename (from|to) |copy (from|to) |--- |\+\+\+ )' "$P/$p" || true; } | tr -d '"' | sed -E 's/^diff --git a\/(.*) b\/(.*)$/\1\n\2/; s/^(rename|copy) (from|to) //; s/^(---|\+\+\+) ([ab]\/)?//; s/\t.*$//' | grep -v '^/dev/null$' | sort -u > "$P/names"
		grep -E '(^|/)\.\.(/|$)|^/' "$P/names" && no "$p goes outside the source"
		B=$(grep -E "$never" "$P/names" | head -3 | tr '\n' ' '); [ -z "$B" ] || no "$p changes ${B}which a repair of stable may not"
	done
	[ $n -gt 0 ] || no "$D has no patch"; echo "Repair of $V: $n patch(es) on $(git log -1 --format='%h, %ci' "$BASE")"
}
page() { # the desktop's page built from this tree's own source (what Blitzen reads of the docs stays as it was); no key is on the disk yet
	[ -f desktop/build19.py ] || return 0; (cd desktop && python3 build19.py ../iso/www/index.html) >/dev/null 2>&1 || return 1; find desktop -name __pycache__ -type d -prune -exec rm -rf {} +; [ ! -f iso/www/blitzen-docs.json ] || git checkout -q HEAD -- iso/www/blitzen-docs.json; }
put() { # the tree HERE made BASE with the patches
	git checkout -q --detach "$BASE"; page && git diff --quiet HEAD -- iso/www && [ -z "$(git ls-files -o --exclude-standard iso/www)" ] || no "$V's own page does not come out here as it was released, so a repaired one would differ by more than the repair"
	for p in $(cd "$P" && ls *.patch | LC_ALL=C sort); do git -c user.name=rudolf-release -c user.email=release@localhost -c commit.gpgsign=false am -q --keep-cr "$P/$p" >/dev/null 2>&1 || { git am --abort 2>/dev/null || true; no "$p does not go onto $V's source"; }; echo "  $p"; done
	# (looked at again as it came out, whatever the patch's own words were; a link is never brought by one either)
	B=$(git diff --name-only --no-renames "$BASE" HEAD | grep -E "$never" | head -3 | tr '\n' ' ') || true; [ -z "$B" ] || no "the patches change ${B}which a repair of stable may not"
	git diff --raw --no-renames "$BASE" HEAD | awk '$2=="120000"||$2=="160000"{e=1} END{exit !e}' && no "the patches bring a link"
	page || no "the page cannot be built with the patches"; git add -A iso/www; git diff --cached --quiet || git -c user.name=rudolf-release -c user.email=release@localhost -c commit.gpgsign=false commit -qm "The page, built from the repaired source"
	TREE=$(git rev-parse 'HEAD^{tree}'); }
case "$1" in
tree) [ -n "$3" ] || no "usage: stablefix.sh tree VERSION OUT"; prep "$2"; put; printf 'version %s\nbase %s\ntree %s\n' "$V" "$BASE" "$TREE" > "$3" ;;
check) prep "$2"; W=$(mktemp -d); git worktree add -q --detach "$W/t" "$BASE"; r=0; (cd "$W/t" && put) || r=1; [ -z "$KEEP" ] || [ $r = 1 ] || { echo "$W/t"; exit 0; }; git worktree remove --force "$W/t"; exit $r ;;
promote) S=$2; echo "$S" | grep -Eqx '[0-9]{10,12}' || no "promote: a release's serial is needed"
	O=$(f stable serial); [ -z "$O" ] || [ "$S" -gt "$O" ] || no "release $S is not newer than stable's $O: computers would refuse it"
	if [ "$(f fix serial)" = "$S" ]; then
		X=$(git show "$PAGES:fix/source.txt" 2>/dev/null) || no "the repair's list does not say what it was built from"
		prep "$(echo "$X" | sed -n 's/^version //p')" >&2; put >&2
		[ "$(echo "$X" | sed -n 's/^tree //p')" = "$TREE" ] || no "the patches on main are no longer those release $S was built from: build the repair again"
		echo fix
	elif [ "$(f beta serial)" = "$S" ]; then echo beta
	else no "neither beta nor the repair is release $S"; fi ;;
*) no "usage: stablefix.sh tree VERSION OUT | promote SERIAL | check VERSION" ;;
esac
