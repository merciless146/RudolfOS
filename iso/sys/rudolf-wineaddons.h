/* 1.6.3 (docs/plan-1.6.3.md Part 23; the owner's photo of 2026-12-03: after some menu choices Starport GE showed a plain white
 * rectangle over the game, only its bottom strip still drawn): Wine Gecko, the web engine Wine's Internet Explorer control
 * (MSHTML, the WebBrowser control) draws with. Without it every web page a Windows program shows inside itself (a game's news,
 * store, rankings or help; an installer's licence page) stays a white rectangle, and Debian's Wine has no package of it and turns
 * Wine's own downloader off (Debian's README.Debian for wine: "The automated downloader for Wine Gecko is intentionally disabled
 * in the Debian wine packages"). winwhite163_t.sh shows both, in Debian 13's Wine 10.0.
 *
 * So rudolf-debian puts it where Debian's Wine looks for it, /usr/share/wine/gecko, when it installs Wine, on Debian's updates
 * and when a Windows program starts while one of the two files is missing (as Debian's root, with the network): the 32- and
 * 64-bit .msi files of the version this Wine was built for (read from its own appwiz.cpl), from WineHQ (dl.winehq.org, https
 * only), each kept only if its SHA-256 is the one below (Wine's own, from its dlls/appwiz.cpl/addons.c, and the same strings are
 * in Debian's appwiz.cpl: winwhite163-check.yml compares them). A prefix takes it from there by itself the first time a program
 * needs it, without a question, including prefixes made before.
 * Wine Gecko is Mozilla's Gecko built by the Wine project, under the Mozilla Public License 2.0, which allows passing it on;
 * it is fetched rather than put on the disc because it is about 105 MB (55 MB + 54 MB) that only people who install Wine need.
 * Wine Mono (.NET) is not fetched: nothing has asked for it yet.
 *
 * Each file is fetched on its own: whichever of the two is missing (a download that failed, or one an update interrupted after
 * the first) is the only one downloaded, and what is there and right is left alone (the owner's ThinkPad, 2026-12-05: only the
 * 32-bit file was there, so 64-bit Windows programs got no web pages). A file that cannot be downloaded is said with its arch
 * and why (WineHQ's answer, the connection, the disk, the certificate, a download cut off), and a file that fails its checksum
 * is said as refused. A failed run leaves no partial file, and the next run (a Windows program's start) tries again.
 *
 * A Gecko version this table does not know (a newer Debian Wine) is said, never guessed: no download without a checksum.
 * Exit 0: Wine Gecko is there; 1: one of the files could not be fetched (said why: trying again may help); 2: this Wine wants a
 * Gecko this Rudolf OS does not know (a newer Rudolf OS is needed). /usr/share/wine/gecko/.rudolf-gecko names the version
 * fetched for this Wine, written only when both files are there and removed otherwise: rudolf-debian status's gecko= reads it
 * (so a Wine upgraded to a newer Gecko, after Debian's update ran this, is not taken as having it). Run inside Debian (run_in,
 * as root).
 *
 * RUDOLF_GECKO_URL: where the files come from, when something sets it; WineHQ's address when it is not set. Only a test sets it
 * (winwhite163_t.sh's stand-in server), and rudolf-debian clears the environment before it runs this, so nothing on a computer
 * can change where its files come from. The https-only rule and the checksums above are the same either way. */
#ifndef RUDOLF_WINEADDONS_H
#define RUDOLF_WINEADDONS_H
#define WINE_ADDONS_SH \
	"set -u; D=/usr/share/wine/gecko; U=${RUDOLF_GECKO_URL:-https://dl.winehq.org/wine/wine-gecko}; " \
	"A=$(ls /usr/lib/i386-linux-gnu/wine/i386-windows/appwiz.cpl /usr/lib/x86_64-linux-gnu/wine/x86_64-windows/appwiz.cpl 2>/dev/null | head -1); " \
	"[ -n \"$A\" ] || { echo 'Wine Gecko: Wine is not installed'; exit 1; }; " \
	"G=$(tr -d '\\000' < \"$A\" | grep -ao 'wine-gecko-[0-9.]*-x86' | head -1 | sed 's/^wine-gecko-//; s/-x86$//'); " \
	"case \"$G\" in " \
	"2.47.4) S86=26cecc47706b091908f7f814bddb074c61beb8063318e9efc5a7f789857793d6; S64=e590b7d988a32d6aa4cf1d8aa3aa3d33766fdd4cf4c89c2dcc2095ecb28d066f;; " \
	"*) echo \"Wine Gecko: this Wine ($(wine --version 2>&1 | head -1)) wants Gecko '$G', which Rudolf OS does not know yet: web pages inside " \
	"Windows programs stay blank until Rudolf OS is updated (https://gitlab.winehq.org/wine/wine/-/wikis/Gecko)\"; rm -f $D/.rudolf-gecko; exit 2;; esac; " \
	"mkdir -p $D; rm -f $D/.rudolf-gecko; R=0; " \
	"if ! command -v curl >/dev/null; then echo 'Wine Gecko: curl is not installed (apt install curl): its files cannot be downloaded'; exit 1; fi; " \
	"find $D -maxdepth 1 -name '.wine-gecko-*.part.*' -mtime +1 -delete 2>/dev/null; " \
	"for a in x86 x86_64; do " \
	"F=wine-gecko-$G-$a.msi; if [ $a = x86 ]; then S=$S86; else S=$S64; fi; " \
	"if [ -f $D/$F ] && [ \"$(sha256sum < $D/$F | cut -d' ' -f1)\" = $S ]; then echo \"Wine Gecko $G ($a): already there\"; continue; fi; " \
	"P=$D/.$F.part.$$; E=$P.err; rm -f $D/$F $P $E; echo \"Wine Gecko $G ($a): downloading, about 55 MB\"; " \
	"X=0; H=$(curl -sS -fL --proto =https --connect-timeout 20 --retry 2 -w '%{http_code}' -o $P \"$U/$G/$F\" 2>$E) || X=$?; " \
	"if [ $X = 0 ] && [ \"$H\" = 200 ] && [ -s $P ]; then " \
	"if [ \"$(sha256sum < $P | cut -d' ' -f1)\" != $S ]; then rm -f $P $E; " \
	"echo \"Wine Gecko $G ($a): the download did not match its checksum, not kept\"; R=1; continue; fi; " \
	"chmod 644 $P && mv -f $P $D/$F && rm -f $E && echo \"Wine Gecko $G ($a): installed in $D\"; continue; fi; " \
	"case $X in 6|7) W=\"could not reach WineHQ (check the internet connection)\";; 28) W=\"WineHQ did not answer in time\";; " \
	"22) W=\"WineHQ answered HTTP $H (it has no such file)\";; 23) W=\"the file could not be written (is the disk full?)\";; " \
	"35|51|60) W=\"the certificate from WineHQ could not be checked\";; 18|56) W=\"the download stopped before it was complete\";; " \
	"0) W=\"WineHQ answered HTTP $H, not the file\";; *) W=\"curl failed (exit $X)\";; esac; " \
	"T=$(head -1 $E 2>/dev/null); rm -f $P $E; " \
	"echo \"Wine Gecko $G ($a): could not be downloaded: $W\"; [ -n \"$T\" ] && echo \"  $T\"; R=1; " \
	"done; " \
	"if [ $R = 0 ]; then echo $G > $D/.rudolf-gecko && chmod 644 $D/.rudolf-gecko; echo \"Wine Gecko $G: both files are in $D\"; " \
	"else M=; for a in x86 x86_64; do [ -s $D/wine-gecko-$G-$a.msi ] || M=\"$M $a\"; done; " \
	"echo \"Wine Gecko $G: still missing:$M (said above why): web pages inside those Windows programs stay blank; the next Windows program's start tries again\"; fi; " \
	"exit $R"
#endif
