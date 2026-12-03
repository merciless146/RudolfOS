/* 1.6.3 (docs/plan-1.6.3.md Part 23; the owner's photo of 2026-12-03: after some menu choices Starport GE showed a plain white
 * rectangle over the game, only its bottom strip still drawn): Wine Gecko, the web engine Wine's Internet Explorer control
 * (MSHTML, the WebBrowser control) draws with. Without it every web page a Windows program shows inside itself (a game's news,
 * store, rankings or help; an installer's licence page) stays a white rectangle, and Debian's Wine has no package of it and turns
 * Wine's own downloader off (Debian's README.Debian for wine: "The automated downloader for Wine Gecko is intentionally disabled
 * in the Debian wine packages"). winwhite163_t.sh shows both, in Debian 13's Wine 10.0.
 *
 * So rudolf-debian puts it where Debian's Wine looks for it, /usr/share/wine/gecko, when it installs Wine and on Debian's
 * updates (as Debian's root, with the network): the 32- and 64-bit .msi files of the version this Wine was built for (read from
 * its own appwiz.cpl), from WineHQ (dl.winehq.org, https only), each kept only if its SHA-256 is the one below (Wine's own, from
 * its dlls/appwiz.cpl/addons.c, and the same strings are in Debian's appwiz.cpl: winwhite163-check.yml compares them). A
 * prefix takes it from there by itself the first time a program needs it, without a question, including prefixes made before.
 * Wine Gecko is Mozilla's Gecko built by the Wine project, under the Mozilla Public License 2.0, which allows passing it on;
 * it is fetched rather than put on the disc because it is about 105 MB (55 MB + 54 MB) that only people who install Wine need.
 * Wine Mono (.NET) is not fetched: nothing has asked for it yet.
 *
 * A Gecko version this table does not know (a newer Debian Wine) is said, never guessed: no download without a checksum.
 * Exit 0: Wine Gecko is there; 1: it could not be fetched (said why: trying again may help); 2: this Wine wants a Gecko this
 * Rudolf OS does not know (a newer Rudolf OS is needed). /usr/share/wine/gecko/.rudolf-gecko names the version fetched for this
 * Wine, written only when both files are there and removed otherwise: rudolf-debian status's gecko= reads it (so a Wine
 * upgraded to a newer Gecko, after Debian's update ran this, is not taken as having it). Run inside Debian (run_in, as root). */
#ifndef RUDOLF_WINEADDONS_H
#define RUDOLF_WINEADDONS_H
#define WINE_ADDONS_SH \
	"set -u; D=/usr/share/wine/gecko; " \
	"A=$(ls /usr/lib/i386-linux-gnu/wine/i386-windows/appwiz.cpl /usr/lib/x86_64-linux-gnu/wine/x86_64-windows/appwiz.cpl 2>/dev/null | head -1); " \
	"[ -n \"$A\" ] || { echo 'Wine Gecko: Wine is not installed'; exit 1; }; " \
	"G=$(tr -d '\\000' < \"$A\" | grep -ao 'wine-gecko-[0-9.]*-x86' | head -1 | sed 's/^wine-gecko-//; s/-x86$//'); " \
	"case \"$G\" in " \
	"2.47.4) S86=26cecc47706b091908f7f814bddb074c61beb8063318e9efc5a7f789857793d6; S64=e590b7d988a32d6aa4cf1d8aa3aa3d33766fdd4cf4c89c2dcc2095ecb28d066f;; " \
	"*) echo \"Wine Gecko: this Wine ($(wine --version 2>&1 | head -1)) wants Gecko '$G', which Rudolf OS does not know yet: web pages inside " \
	"Windows programs stay blank until Rudolf OS is updated (https://gitlab.winehq.org/wine/wine/-/wikis/Gecko)\"; rm -f $D/.rudolf-gecko; exit 2;; esac; " \
	"mkdir -p $D; R=0; " \
	"for a in x86 x86_64; do " \
	"F=wine-gecko-$G-$a.msi; if [ $a = x86 ]; then S=$S86; else S=$S64; fi; " \
	"if [ -f $D/$F ] && [ \"$(sha256sum < $D/$F | cut -d' ' -f1)\" = $S ]; then echo \"Wine Gecko $G ($a): already there\"; continue; fi; " \
	"rm -f $D/$F $D/.$F.part; echo \"Wine Gecko $G ($a): downloading, about 55 MB\"; " \
	"if ! command -v curl >/dev/null; then echo 'Wine Gecko: curl is not installed (apt install curl)'; R=1; continue; fi; " \
	"if ! curl -fsSL --proto =https --retry 2 -o $D/.$F.part https://dl.winehq.org/wine/wine-gecko/$G/$F; then " \
	"rm -f $D/.$F.part; echo \"Wine Gecko $G ($a): could not be downloaded\"; R=1; continue; fi; " \
	"if [ \"$(sha256sum < $D/.$F.part | cut -d' ' -f1)\" != $S ]; then rm -f $D/.$F.part; " \
	"echo \"Wine Gecko $G ($a): the download did not match its checksum, not kept\"; R=1; continue; fi; " \
	"chmod 644 $D/.$F.part && mv -f $D/.$F.part $D/$F && echo \"Wine Gecko $G ($a): installed in $D\"; " \
	"done; if [ $R = 0 ]; then echo $G > $D/.rudolf-gecko && chmod 644 $D/.rudolf-gecko; else rm -f $D/.rudolf-gecko; fi; exit $R"
#endif
