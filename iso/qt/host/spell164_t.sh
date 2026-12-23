#!/bin/sh
# 1.6.4 (plan Part 21, item 16): /usr/lib/rudolf/spell: the dictionaries' links in a profile and the languages' policy, in a temporary
# folder. Also: every start of Rudolf OS's Chromium has the switch and the dictionaries (the session, rudolfd, Native, shellfix).
R=$(cd "$(dirname "$0")/../../sys" && pwd); S=$R/root/usr/lib/rudolf/spell; T=$(mktemp -d); trap 'rm -rf $T' EXIT; F=0
ok() { if [ "$1" = 0 ]; then echo "PASS $2"; else echo "FAIL $2"; F=1; fi; }
export SPELL_OWN=$R/root/usr/share/rudolf/spell SPELL_PKG=$T/pkg SPELL_MAD=$T/mad; mkdir -p $T/pkg
P=$T/p; sh $S link $P; EN=$(ls $SPELL_OWN | grep bdic)
[ "$(readlink $P/Dictionaries/$EN)" = "$SPELL_OWN/$EN" ] && [ "$(head -c4 $P/Dictionaries/$EN)" = BDic ]; ok $? "a new profile has English, a real dictionary ($EN)"
[ "$(stat -c %a $P)" = 700 ]; ok $? "the profile it makes is its user's only (0700)"
sh $S policy; [ ! -e $T/mad/rudolf-spell.json ]; ok $? "no add-on, no policy"
mkdir -p $T/pkg/rudolf-spell-de/spell/de $T/pkg/rudolf-spell-pt/spell/pt-BR $T/pkg/rudolf-other/spell/fr "$T/pkg/rudolf-spell-bad/spell/x\"y" $T/pkg/rudolf-spell-lnk/spell/it
echo BDicx > $T/pkg/rudolf-spell-de/spell/de/de-DE-3-0.bdic; echo BDicx > $T/pkg/rudolf-spell-pt/spell/pt-BR/pt-BR-3-0.bdic; echo BDicx > $T/pkg/rudolf-other/spell/fr/fr-FR-3-0.bdic
echo BDicx > "$T/pkg/rudolf-spell-bad/spell/x\"y/a-1-0.bdic"; ln -s /etc/passwd $T/pkg/rudolf-spell-lnk/spell/it/it-IT-3-0.bdic
sh $S policy; [ "$(cat $T/mad/rudolf-spell.json)" = '{"SpellcheckLanguage":["de","pt-BR"]}' ]; ok $? "two add-ons: their languages turned on; another package, a bad name and a link are not: $(cat $T/mad/rudolf-spell.json)"
sh $S link $P; [ -e $P/Dictionaries/de-DE-3-0.bdic ] && [ -e $P/Dictionaries/pt-BR-3-0.bdic ] && [ ! -e $P/Dictionaries/fr-FR-3-0.bdic ] && [ ! -e $P/Dictionaries/it-IT-3-0.bdic ]; ok $? "their dictionaries are in the profile, the others not"
rm -r $T/pkg/rudolf-spell-de; rm $P/Dictionaries/$EN; echo own > $P/Dictionaries/$EN; sh $S policy; sh $S link $P
[ ! -L $P/Dictionaries/de-DE-3-0.bdic ] && [ "$(cat $P/Dictionaries/$EN)" = own ] && [ "$(cat $T/mad/rudolf-spell.json)" = '{"SpellcheckLanguage":["pt-BR"]}' ]; ok $? "an add-on removed: its link and language go; a dictionary Chromium has already is kept"
G=$(sed -n 's/^QUIET=//p' $R/root/usr/lib/rudolf/session); A=$(grep -c -- '--no-default-browser-check' $R/root/usr/lib/rudolf/session); B=$(grep -c -- '--no-default-browser-check $QUIET' $R/root/usr/lib/rudolf/session)
[ -n "$G" ] && [ "$A" = "$B" ]; ok $? "the session: every start of Chromium has it ($B of $A)"
for f in rudolfd.c rudolfd-extwin.inc rudolf-shellfix.c; do A=$(grep -v '^ *\(/\*\|\*\)' $R/$f | grep -c -- '--no-default-browser-check'); B=$(grep -- '--no-default-browser-check' $R/$f | grep -c -- "$G"); [ "$A" -gt 0 ] && [ "$A" = "$B" ]; ok $? "$f: every start of Chromium has it ($B of $A)"; done
for f in rudolfd.c rudolfd-extwin.inc rudolfd-desktop.inc rudolf-native.c; do grep -q 'rudolf/spell' $R/$f; ok $? "$f: its profiles get the dictionaries"; done
for f in root/usr/lib/rudolf/session rudolfd.c rudolfd-extwin.inc; do A=$(grep -c -- '--disable-features=Tr' $R/$f); B=$(grep -c -- '--disable-features=Tr[^ "]*,AutofillServerCommunication' $R/$f); [ "$A" -gt 0 ] && [ "$A" = "$B" ]; ok $? "$f: a page's form is not asked about ($B of $A)"; done
exit $F
