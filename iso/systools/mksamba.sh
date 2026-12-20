#!/bin/sh
# Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 23; the owner, 2026-12-20: "Samba"): the share server's programs in the base layer,
# from the build machine's Ubuntu 24.04 package samba (GPL-3.0; its copyright file goes with it):
#   usr/sbin/smbd          the server (rudolf-smb starts it, confined, only while a folder is shared)
#   usr/bin/pdbedit        the share password kept (rudolf-smb gives it on standard input, never as an argument)
#   usr/bin/smbstatus      who is connected (File Explorer's Sharing tab)
#   usr/lib/MA/samba/...   Samba's own libraries, where the programs look for them (their RUNPATH), and gensec's krb5
#                          module, the one smbd opens itself (dlopen) when a client signs in
#   every other library they link, where the base layer has none of it
# Nothing of Samba's own start-up (no systemd unit, no /etc/samba, no nmbd, no winbindd, no samba-ad-dc): rudolf-smb writes
# its settings in /run/rudolf/smb and runs smbd only while a folder is shared.
# Prints the kilobytes added; fails when the package is missing.
#   sh mksamba.sh ROOT [BASEROOT]     (BASEROOT: where to look for libraries already there, ROOT itself by default)
# GPL-2.0-or-later.
set -e
ROOT=$1; BASE=${2:-$1}; [ -d "$ROOT" ] || { echo "usage: mksamba.sh ROOT [BASEROOT]"; exit 2; }
MA=$(gcc -print-multiarch 2>/dev/null || true); [ -n "$MA" ] || MA=x86_64-linux-gnu
for p in /usr/sbin/smbd /usr/bin/pdbedit /usr/bin/smbstatus; do [ -x "$p" ] || { echo "mksamba: $p is missing on the build machine (apt-get install samba)"; exit 1; }; done
SL=/usr/lib/$MA/samba; [ -d "$SL/gensec" ] || { echo "mksamba: $SL/gensec is missing (apt-get install samba)"; exit 1; }
B=0
add() { mkdir -p "$ROOT$(dirname "$2")"; cp -L "$1" "$ROOT$2"; B=$((B + $(stat -L -c %s "$1"))); }
there() { [ -e "$BASE$1" ] || [ -e "$ROOT$1" ] || [ -e "$BASE/usr/lib/$MA/$(basename "$1")" ] || [ -e "$BASE/lib/$MA/$(basename "$1")" ]; }
deps() { ldd "$1" 2>/dev/null | awk '/=>/ && $3 ~ /^\// {print $3}'; }
add /usr/sbin/smbd /usr/sbin/smbd; add /usr/bin/pdbedit /usr/bin/pdbedit; add /usr/bin/smbstatus /usr/bin/smbstatus
for m in "$SL"/gensec/*.so; do add "$m" "${m}"; done
for f in /usr/sbin/smbd /usr/bin/pdbedit /usr/bin/smbstatus "$SL"/gensec/*.so; do
	for l in $(deps "$f"); do
		r=$(readlink -f "$l")
		case "$l" in "$SL"/*) [ -e "$ROOT$l" ] || add "$r" "$l";;
		*) there "$l" || add "$r" "/usr/lib/$MA/$(basename "$l")";; esac
	done
done
# every library linked: there now, or the build fails here rather than on the computer
miss=; for f in "$ROOT/usr/sbin/smbd" "$ROOT/usr/bin/pdbedit" "$ROOT/usr/bin/smbstatus"; do
	for l in $(objdump -p "$f" | awk '/NEEDED/{print $2}'); do
		[ -e "$ROOT$SL/$l" ] || there "/usr/lib/$MA/$l" || [ -e "$ROOT/usr/lib/$MA/$l" ] || miss="$miss $l"
	done
done
[ -z "$miss" ] || { echo "mksamba: libraries missing:$miss"; exit 1; }
mkdir -p "$ROOT/usr/share/doc/samba"; cp /usr/share/doc/samba/copyright "$ROOT/usr/share/doc/samba/copyright" 2>/dev/null || true
echo "$((B / 1024)) KB: smbd, pdbedit, smbstatus $(smbd --version | awk '{print $2}') with Samba's libraries"
