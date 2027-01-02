#!/bin/bash
# 1.6.5 (docs/plan-1.6.5.md, Part 23, item 1): the compilers the measure needs, on GitHub's test machine only; never part of Rudolf OS.
# Each from its project's own address at a fixed version, and not used unless its SHA-256 sum is the one written here.
#   langtools.sh rust|blood       (into $RUST_DIR, default /opt/rust; $BLOOD_DIR, default /opt/blood)
# C++, Python and the Clang that Blood needs are the test machine's own (Ubuntu's signed packages): nothing is fetched for them.
# GPL-2.0-or-later.
set -e
get() { # URL SUM OUT
	curl -fsSL --retry 3 --proto '=https' -o "$3" "$1"; local g; g=$(sha256sum "$3" | cut -c1-64)
	[ "$g" = "$2" ] || { echo "::error::$1 has the sum $g, not $2: not used"; rm -f "$3"; exit 1; }; echo "$1: SHA-256 $g, as written here"
}
W=$(mktemp -d)
case $1 in
rust) # the version Debian 13 has (Part 23, item 3)
	get https://static.rust-lang.org/dist/rust-1.85.1-x86_64-unknown-linux-gnu.tar.xz RUSTSUM "$W/r.tar.xz"
	tar -xJf "$W/r.tar.xz" -C "$W"; sudo "$W"/rust-1.85.1-x86_64-unknown-linux-gnu/install.sh --prefix="${RUST_DIR:-/opt/rust}" --components=rustc,rust-std-x86_64-unknown-linux-gnu --disable-ldconfig >/dev/null
	"${RUST_DIR:-/opt/rust}/bin/rustc" --version;;
blood) # the newest release on 2027-01-02; its sum as its release page gives it
	get https://github.com/anomalyco/blood/releases/download/v0.0.22/blood-0.0.22-linux-x86_64.tar.gz f2189452575967f00d754e8a9c67dc6a915f9d8e8110b65514dcf52547e20b7b "$W/b.tar.gz"
	D=${BLOOD_DIR:-/opt/blood}; sudo mkdir -p "$D"; sudo tar -xzf "$W/b.tar.gz" -C "$D" --no-same-owner
	# (the program in $D/bin whatever folder the archive has)
	if [ ! -x "$D/bin/blood" ]; then B=$(find "$D" -type f -name blood -perm -u+x | head -1); [ -n "$B" ] || { find "$D" -maxdepth 3 | head -50; exit 1; }; sudo mkdir -p "$D/bin"; sudo ln -s "$B" "$D/bin/blood"; fi
	"$D/bin/blood" --version;;
*) echo "langtools.sh rust|blood"; exit 1;;
esac
rm -rf "$W"
