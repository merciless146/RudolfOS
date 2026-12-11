#!/bin/sh
# Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 19, item 4): the Library as the host of the signed system extensions. Puts the
# packages and their signed list (DIR: *.rpk, index.txt, index.sig, all signed with the release key, the modules with the
# Secure Boot key) in the release TAG of the Library's repository (rudolfos-library), as they are in the system's own:
# hosting only. Computers check the release key's signatures whichever address they read (rpk.c: a list or package the
# Library key signs offers or installs no extension). The packages first, their list after, so a computer never reads a
# list naming a file not there yet. Run by rudolf-release2.yml and extensions.yml with LIB_TOKEN, the owner's token for
# the Library's releases only (the "release" environment's secret LIBRARY_RELEASE_TOKEN): without it, nothing is
# uploaded and it says so (the extensions are still hosted with the release). The token is never printed.
#   sh libhost.sh TAG DIR "NOTES"        LIBRARY_REPO: OWNER/rudolfos-library by default (the owner of this repository's)
# GPL-2.0-or-later.
TAG=$1; D=$2; NOTES=$3
R=${LIBRARY_REPO:-${GITHUB_REPOSITORY_OWNER:-merciless146}/rudolfos-library}
if [ -z "$LIB_TOKEN" ]; then echo "::notice title=Library::LIBRARY_RELEASE_TOKEN is not set: the system extensions are not put on the Library ($R); they are hosted with the release only"; exit 0; fi
[ -n "$TAG" ] && [ -f "$D/index.txt" ] && [ -f "$D/index.sig" ] && ls "$D"/*.rpk >/dev/null 2>&1 || { echo "libhost: nothing to host in $D"; exit 0; }
export GH_TOKEN="$LIB_TOKEN"
gh release view "$TAG" --repo "$R" >/dev/null 2>&1 || gh release create "$TAG" --repo "$R" --latest=false --title "Rudolf OS system extensions ($TAG)" --notes "$NOTES" || { echo "::error title=Library::the release $TAG could not be made on $R"; exit 1; }
gh release upload "$TAG" --repo "$R" "$D"/*.rpk --clobber && gh release upload "$TAG" --repo "$R" "$D/index.txt" "$D/index.sig" --clobber || { echo "::error title=Library::the files could not be put on $R ($TAG)"; exit 1; }
echo "::notice title=Library::the system extensions for $TAG are on $R too"
