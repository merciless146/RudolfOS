/* 1.6.4 (docs/plan-1.6.4.md Part 9, item 4): what rudolf-debian runs inside Debian, as Debian's root, to give it the
 * Rudolf OS Library's packages of Debian packages (rpk kind "debs") and to give Debian its own back. MADE by
 * iso/systools/mkdebsh.py from iso/sys/rudolf-debs.sh, which says what it does: edit that file, then run the tool. */
#ifndef RUDOLF_DEBS_H
#define RUDOLF_DEBS_H
#define DEBS_SH \
	"set -u\n" \
	"L=/var/lib/rudolf-debs; E=/etc/apt; C=${1:-}; N=${2:-}\n" \
	"say() { echo \"debs $*\"; }\n" \
	"case \"$C\" in state) ;; *) case \"$N\" in ''|*[!a-z0-9_-]*) say \"refused: not a package name\"; exit 2;; esac;; esac\n" \
	"# the installed ones of a list of names: \"BINARY-PACKAGE VERSION\" lines\n" \
	"inst() { for p in $1; do dpkg-query -W -f='${binary:Package} ${Version} ${db:Status-Status}\\n' \"$p\" 2>/dev/null; done | awk '$3 == \"installed\" {print $1, $2}'; }\n" \
	"# (1.6.5) ...and those an installation that was cut off left half done: taken from the new source with the others, or nothing else installs\n" \
	"part() { for p in $1; do dpkg-query -W -f='${binary:Package} ${db:Status-Status}\\n' \"$p\" 2>/dev/null; done | awk '$2 != \"not-installed\" && $2 != \"config-files\" {print $1}'; }\n" \
	"# ...with what those need from the same source (apt refuses a half done package named without its missing partner): LIST PACKAGES-FILE\n" \
	"need() { awk -v want=\"$1\" '\n" \
	"\t/^Package:/ {p=$2} /^Architecture:/ {a=$2} /^(Pre-)?Depends:/ {sub(/^[^:]*:/, \"\"); d=d \",\" $0}\n" \
	"\t/^$/ {if (p != \"\") {have[p \":\" a]=1; dep[p \":\" a]=d}; p=a=d=\"\"}\n" \
	"\tfunction key(n, ar) {return (n \":\" ar) in have ? n \":\" ar : (n \":all\") in have ? n \":all\" : (n \":amd64\") in have ? n \":amd64\" : \"\"}\n" \
	"\tEND {k=split(want, q, \" \"); for (i=1; i<=k; i++) {n=q[i]; ar=\"amd64\"; if (split(n, z, \":\") > 1) {n=z[1]; ar=z[2]} q[i]=key(n, ar)}\n" \
	"\t\tfor (i=1; i<=k; i++) {if (q[i] == \"\" || q[i] in seen) continue; seen[q[i]]=1; print q[i]; split(q[i], z, \":\"); ar=z[2] == \"all\" ? \"amd64\" : z[2]\n" \
	"\t\t\tm=split(dep[q[i]], e, \",\"); for (j=1; j<=m; j++) {x=e[j]; sub(/\\|.*/, \"\", x); sub(/\\(.*/, \"\", x); gsub(/[ \\t]/, \"\", x); sub(/:any$/, \"\", x); if (x != \"\") {y=key(x, ar); if (y != \"\") q[++k]=y}}}}' \"$2\"; }\n" \
	"case \"$C\" in\n" \
	"state)\n" \
	"\tfor d in \"$L\"/*/; do [ -f \"$d.version\" ] || continue; d=${d%/}; echo \"have ${d##*/} $(head -n1 \"$d/.version\")\"; done\n" \
	"\tfor r in \"$L\"/.return-*; do [ -f \"$r\" ] && echo \"return ${r##*/.return-}\"; done\n" \
	"\texit 0;;\n" \
	"add)\n" \
	"\tS=/proc/self/fd/3\n" \
	"\t[ -d \"$S\" ] && [ -f \"$S/.debs\" ] && [ -f \"$S/.version\" ] || { say \"refused: nothing was handed over\"; exit 2; }\n" \
	"\tcase \"$(cat /etc/debian_version 2>/dev/null)\" in 13*|trixie*) ;; *) say \"refused: $N was built for Debian 13, and this Debian is $(cat /etc/debian_version 2>/dev/null)\"; exit 2;; esac\n" \
	"\tA=\" $(head -n1 \"$S/.debs\") \"; M=$(head -n1 \"$S/.main\" 2>/dev/null); V=$(head -n1 \"$S/.version\")\n" \
	"\tmkdir -p \"$L\" && chmod 755 \"$L\" || exit 1\n" \
	"\tT=\"$L/.new-$N\"; rm -rf \"$T\"; mkdir \"$T\" || exit 1\n" \
	"\tbad() { rm -rf \"$T\"; say \"refused: $*\"; exit 2; }\n" \
	"\tk=0\n" \
	"\tfor f in \"$S\"/*.deb; do\n" \
	"\t\t[ -f \"$f\" ] || continue; b=${f##*/}\n" \
	"\t\tcase \"$b\" in .*|*[!A-Za-z0-9._+~-]*) bad \"a file name Rudolf OS does not take ($b)\";; esac\n" \
	"\t\tcp \"$f\" \"$T/$b\" || bad \"$b could not be copied (is the disk full?)\"\n" \
	"\t\tc=$(dpkg-deb -f \"$T/$b\") || bad \"$b is not a Debian package\"\n" \
	"\t\tp=$(dpkg-deb -f \"$T/$b\" Package); v=$(dpkg-deb -f \"$T/$b\" Version); a=$(dpkg-deb -f \"$T/$b\" Architecture)\n" \
	"\t\tcase \"$A\" in *\" $p \"*) ;; *) bad \"$b is the package $p, which $N does not list\";; esac\n" \
	"\t\tcase \"$v\" in *+rudolf[0-9]*) ;; *) bad \"$b ($p $v) is not one of Rudolf OS's builds (+rudolf)\";; esac\n" \
	"\t\tcase \"$a\" in amd64|i386|all) ;; *) bad \"$b is for $a\";; esac\n" \
	"\t\tprintf '%s\\n' \"$c\" | grep -qiE '^(Filename|Size|MD5sum|SHA1|SHA256|SHA512):|^$' && bad \"$b's own information has a line a package list would misread\"\n" \
	"\t\t{ printf '%s\\n' \"$c\"; echo \"Filename: ./$b\"; echo \"Size: $(stat -c %s \"$T/$b\")\"; echo \"SHA256: $(sha256sum \"$T/$b\" | cut -d' ' -f1)\"; echo; } >> \"$T/Packages\"\n" \
	"\t\tk=$((k+1))\n" \
	"\tdone\n" \
	"\t[ $k -gt 0 ] || bad \"$N holds no Debian packages\"\n" \
	"\t# (with the list's hash: apt takes a changed list only from a Release that names it)\n" \
	"\tprintf 'Origin: Rudolf OS\\nLabel: %s\\nSuite: rudolf\\nCodename: rudolf\\nDate: %s\\nDescription: %s %s, from the Rudolf OS Library\\nSHA256:\\n %s %s Packages\\n' \"$N\" \"$(LC_ALL=C date -u '+%a, %d %b %Y %H:%M:%S UTC')\" \"$N\" \"$V\" \"$(sha256sum \"$T/Packages\" | cut -d' ' -f1)\" \"$(stat -c %s \"$T/Packages\")\" > \"$T/Release\"\n" \
	"\tprintf '%s\\n' \"$V\" > \"$T/.version\"; printf '%s\\n' \"$A\" > \"$T/.debs\"\n" \
	"\tF=1; [ -d \"$L/$N\" ] && F=0\n" \
	"\trm -rf \"$L/.old-$N\"; if [ $F = 0 ]; then mv \"$L/$N\" \"$L/.old-$N\" || bad \"it could not be put in place\"; fi\n" \
	"\tmv \"$T\" \"$L/$N\" || bad \"it could not be put in place\"\n" \
	"\trm -rf \"$L/.old-$N\" \"$L/.return-$N\"; chmod -R a+rX \"$L/$N\"\n" \
	"\tprintf 'Types: deb\\nURIs: file:%s/%s\\nSuites: ./\\nTrusted: yes\\n' \"$L\" \"$N\" > \"$E/sources.list.d/rudolf-$N.sources\"\n" \
	"\tprintf 'Explanation: Rudolf OS: %s from the Rudolf OS Library, taken before Debian'\"'\"'s own (removed with it)\\nPackage: %s\\nPin: release o=Rudolf OS,l=%s\\nPin-Priority: 1001\\n' \"$N\" \"$(echo $A)\" \"$N\" > \"$E/preferences.d/rudolf-$N\"\n" \
	"\tsay \"step Giving $N $V to Debian\"\n" \
	"\tapt-get update -q || say \"note: Debian's own package lists could not all be fetched (no network?); $N's are in place\"\n" \
	"\tI=$(part \"$A\"); H=$(inst \"$A\" | wc -l); r=0\n" \
	"\t[ -z \"$I\" ] || [ \"$(echo \"$I\" | wc -l)\" = \"$H\" ] || { say \"step Finishing $N, which an installation that was cut off left half done\"; I=$(need \"$(echo $I)\" \"$L/$N/Packages\"); }\n" \
	"\tif [ -n \"$I\" ]; then apt-get install -y -q -f --allow-downgrades -o Dpkg::Options::=--force-confold $I || r=1\n" \
	"\telif [ $F = 1 ] && [ -n \"$M\" ] && [ \"${3:-}\" = main ]; then\n" \
	"\t\tcase \" $M \" in *:i386*) dpkg --add-architecture i386 && apt-get update -q;; esac\n" \
	"\t\tsay \"step Installing $M\"; apt-get install -y -q --install-recommends $M || r=1\n" \
	"\tfi\n" \
	"\tU=$(inst \"$A\" | awk '$2 ~ /\\+rudolf[0-9]/ {print $1 \" \" $2}' | tr '\\n' ',')\n" \
	"\tO=$(inst \"$A\" | awk '$2 !~ /\\+rudolf[0-9]/ {print $1 \" \" $2}' | tr '\\n' ',')\n" \
	"\t[ -n \"$O\" ] && { say \"note: still Debian's own: ${O%,}\"; r=1; }\n" \
	"\tif [ -n \"$U\" ]; then say \"in use $N $V: ${U%,}\"; else say \"ready $N $V: Debian takes it when any of these is installed:$(echo \"$A\" | sed 's/  */ /g; s/ $//')\"; fi\n" \
	"\tapt-get clean\n" \
	"\texit $r;;\n" \
	"return)\n" \
	"\tP=$(head -n1 \"$L/$N/.debs\" 2>/dev/null || head -n1 \"$L/.return-$N\" 2>/dev/null)\n" \
	"\trm -f \"$E/sources.list.d/rudolf-$N.sources\" \"$E/preferences.d/rudolf-$N\"\n" \
	"\t[ -n \"$P\" ] || { rm -rf \"$L/$N\" \"$L/.return-$N\"; exit 0; }\n" \
	"\tmkdir -p \"$L\" && printf '%s\\n' \"$P\" > \"$L/.return-$N\" || exit 1\n" \
	"\trm -rf \"$L/$N\"\n" \
	"\tsay \"step Giving Debian its own packages back\"\n" \
	"\tapt-get update -q || say \"note: Debian's own package lists could not all be fetched (no network?)\"\n" \
	"\tB=\"\"; X=\"\"\n" \
	"\tfor b in $(inst \"$P\" | awk '$2 ~ /\\+rudolf[0-9]/ {print $1}'); do\n" \
	"\t\t# (Debian's candidate now that the source is gone: its newest, or what the person's own pins choose)\n" \
	"\t\tv=$(apt-cache policy \"$b\" | awk '$1 == \"Candidate:\" {print $2; exit}')\n" \
	"\t\tcase \"$v\" in ''|'(none)'|*+rudolf[0-9]*) X=\"$X $b\";; *) B=\"$B $b=$v\";; esac\n" \
	"\tdone\n" \
	"\t[ -z \"$B\" ] || apt-get install -y -q --allow-downgrades -o Dpkg::Options::=--force-confold $B || say \"note: Debian's own could not all be installed now\"\n" \
	"\tK=$(inst \"$P\" | awk '$2 ~ /\\+rudolf[0-9]/ {print $1}' | tr '\\n' ' ')\n" \
	"\tapt-get clean\n" \
	"\tif [ -z \"$K\" ]; then rm -f \"$L/.return-$N\"; say \"returned $N: Debian's own packages are back\"; exit 0; fi\n" \
	"\tsay \"kept $N: ${K% } stay Rudolf OS's until Debian's own can be got (tried again at Debian's next update)\"; exit 1;;\n" \
	"esac\n" \
	"say \"refused: state, add or return\"; exit 2\n"
#endif
