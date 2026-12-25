#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 20, item 1's last step): Emu's game library in the account's own home (rudolfd-games.inc). On a real
# ext4 drive with the encrypt feature, as RUDOLFDATA: the shared library (/home/rudolf/Games) copied once into ~/Games by a child that
# is the account's user, read back, then bound over /home/rudolf/Games while the account is signed in; a full disk, a sign-out in the
# middle, a file of the account's own with the same name, a save made meanwhile, links planted in the library and in the home; games
# added and info as the account's user; Guest and nobody with the shared library; its deletion only once every account has moved
# (7 days later: here 4 seconds, -DGF_KEEP; the room left over 8 MB, not 256: -DGF_ROOM), never what came after. GF_VIA=helper: the sign-in through the real drives helper and
# drives-home. Made-up files only. The accounts' users are
# 41001 to 41003, nobody's here: a sign-out stops every program of the account's user (on GitHub's runner 1001 is the runner). Needs root (a loop device, a private mount namespace).   sh gamesfold164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$GF_INNER" ] && exec env GF_INNER=1 unshare -m --propagation private sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); SYSD=$HERE/../../sys; T=$(mktemp -d /tmp/gamesfold.XXXXXX); chmod 0711 $T
N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 1200)"; F=$((F+1)); fi; }
hs() { case "$1" in *"$2"*) return 0;; esac; return 1; }
nap() { timeout "$1" tail -f /dev/null; }
RDIR=; [ "$GF_VIA" = helper ] && { RDIR="-DRD_ROOT_DIR=\"$T/root\""; mkdir -p $T/root; echo "(through the drives helper and drives-home)"; }
gcc -O1 -w -DGF_KEEP=4 -DGF_ROOM=8388608 $RDIR -o $T/t $HERE/fixtures/gamesapi.c -lz 2>$T/cc || { tail -5 $T/cc; echo "FAIL build"; exit 1; }
cp $SYSD/root/usr/lib/rudolf/games-import.sh $T/games-import.sh
if [ "$GF_VIA" = helper ]; then CF="-O1 -w -DRR_TEST -DRR_TEST_CONF=\"$T/rr.conf\""
	gcc $CF -o $T/root/drives $SYSD/rudolf-drives.c && gcc $CF -DGF_KEEP=4 -DGF_ROOM=8388608 -o $T/root/drives-home $SYSD/rudolf-drives-home.c -lz || { echo "FAIL build the helpers"; exit 1; }
	chmod 700 $T/root/*; fi
truncate -s 400M $T/img; mkfs.ext4 -q -F -m 0 -O encrypt $T/img
mount -t tmpfs none /run; mkdir -p /run/rudolf; chmod 755 /run /run/rudolf; mount -t tmpfs none /media; mkdir -p /persist /usr/lib/rudolf
mount -o loop $T/img /persist 2>/dev/null || { echo "SKIP: no loop device"; exit 0; }
chmod 755 /persist; touch /run/rudolf/persistent
[ -e /usr/lib/rudolf/games-import.sh ] || { mount -t tmpfs none /usr/lib/rudolf; chmod 755 /usr/lib/rudolf; : > /usr/lib/rudolf/games-import.sh; }
mount --bind $T/games-import.sh /usr/lib/rudolf/games-import.sh; chmod 755 $T/games-import.sh
cp /etc/passwd $T/passwd; cp /etc/group $T/group; cp /etc/shadow $T/shadow; chmod 600 $T/shadow; sed -i '/^rudolf:/d' $T/passwd $T/group; echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' >> $T/passwd; for u in rudolf acct41001 acct41002 acct41003; do sed -i "/^$u:/d" $T/shadow; echo "$u:*:19000:0:99999:7:::" >> $T/shadow; done
for u in 41001 41002 41003; do echo "acct$u:x:$u:$u::/home/acct$u:/bin/sh" >> $T/passwd; echo "acct$u:x:$u:" >> $T/group; done; echo 'rudolf:x:1000:acct41001,acct41002,acct41003' >> $T/group
mount --bind $T/passwd /etc/passwd; mount --bind $T/group /etc/group; mount --bind $T/shadow /etc/shadow
mount -t tmpfs none /home; chmod 755 /home; mkdir -p /persist/home/rudolf /home/rudolf; chown 1000:1000 /persist/home/rudolf; mount --bind /persist/home/rudolf /home/rudolf   # (as rudolf-init)
mkdir -p /persist/etc/rudolf /persist/var/log /persist/accounts; chmod 711 /persist/accounts
printf 'uAnn1 41001\nuBob2 41002\n-uGone 41009\n' > $T/map
R=/persist/accounts; S=/persist/home/rudolf/Games; L=/persist/etc/rudolf/games-fold; H=/persist/var/log/health.log
export GAPI_ROOT=$R GAPI_MAP=$T/map
[ "$GF_VIA" = helper ] && printf 'RR_TEST_DIR=%s\nRR_TEST_HOMEROOT=%s\nRR_TEST_NOBIND=0\nRR_TEST_AUON=1\nRR_TEST_AUMAP=%s\nRR_TEST_HEALTH=%s\n' $T/root $R $T/map $T/rrhealth > $T/rr.conf
t() { $T/t "$@"; }
for a in 1 2 3; do head -c 64 /dev/urandom | od -An -tx1 | tr -d ' \n' > $T/k$a; done
in_() { t "POST home/unlock?acct=$1&session=1 <$T/k$2"; }
bound() { [ "$(stat -c %d:%i /home/rudolf/Games 2>/dev/null)" = "$(stat -c %d:%i $R/$1/Games 2>/dev/null)" ]; }
hl() { cat $H /run/rudolf/health.log 2>/dev/null; }

# ---- the shared library as 1.6.3 left it: a game, a save only the desktop's user may read, a disc's folder, names with spaces and
# capitals, a large file, a link out of it, and one another account saved
mkdir -p $S/SNES/Saves "$S/DC/Made Up Disc" $S/PS1/BIOS $S/DS/States
head -c 300000 /dev/urandom > $S/SNES/made-up.sfc; echo save-1 > $S/SNES/Saves/made-up.sav; printf '1\n' > "$S/DC/Made Up Disc/Made Up Disc.gdi"; head -c 100000 /dev/urandom > "$S/DC/Made Up Disc/track 01.bin"
head -c 30000000 /dev/urandom > $S/DS/large.nds; echo bob-state > $S/DS/States/bob.st1; ln -s /etc/shadow $S/SNES/link.sfc; echo hidden > $S/SNES/.note
chown -hR 1000:1000 $S; chown 41002:1000 $S/DS/States/bob.st1; chmod 0600 $S/SNES/Saves/made-up.sav $S/DS/States/bob.st1; chmod 0755 $S $S/SNES; touch -d '2024-05-06 07:08:09' $S/SNES/made-up.sfc
(cd $S && find . -type f | sort | xargs -d '\n' sha256sum) > $T/lib.sums

# ---- Ann's first sign-in on this version; she has a Games folder of her own (~/Games/SNES/made-up.sfc, another file), and the disk is full
o=$(in_ uAnn1 1; t "POST home/lock?acct=uAnn1")   # (the folder made; stopped at once: below)
ok "1. signed out at once: the move stopped, nothing switched, the shared library whole and unbound" "$(! grep -qs uAnn1 $L && [ "$(stat -c %d:%i /home/rudolf/Games)" = "$(stat -c %d:%i $S)" ] && (cd $S && sha256sum --quiet -c $T/lib.sums) >/dev/null 2>&1 && [ ! -e $R/uAnn1/Games ] && echo 1)" "$o $(cat $L 2>&1)"
t "POST home/unlock?acct=uAnn1 <$T/k1" >/dev/null; [ -d $R/uAnn1/Documents ] || echo "(not open: $o)"
mkdir -p $R/uAnn1/Games/SNES $R/uAnn1/Games/Wine; echo "Ann's own" > $R/uAnn1/Games/SNES/made-up.sfc; echo w > $R/uAnn1/Games/Wine/w.exe; chown -R 41001:41001 $R/uAnn1/Games
t "POST home/lock?acct=uAnn1" >/dev/null
fr=$(df -Pk /persist | awk 'NR==2{print $4}'); fallocate -l $(( (fr - 20000) * 1024 )) /persist/fill
o=$(in_ uAnn1 1; t WAIT "GET games/info")
ok "2. not enough room: the shared library stays the library (not bound, nothing marked), and the desktop is told why" "$(! grep -qs uAnn1 $L && ! bound uAnn1 && hs "$o" '"own":false' && hs "$o" '"state":"failed"' && hs "$o" 'more free space is needed' && echo 1)" "$o"
ok "3. ...said in System health, with when it is tried again" "$(hl | grep 'could not be moved into the account uAnn1' | grep -q 'tried again at the next sign-in' && echo 1)" "$(hl | tail -3)"
ok "4. ...and nothing half-done in ~/Games: Ann's own files only" "$([ "$(find $R/uAnn1/Games -type f | wc -l)" = 2 ] && echo 1)" "$(find $R/uAnn1/Games)"
t "POST home/lock?acct=uAnn1" >/dev/null; rm /persist/fill; sync
t "POST home/unlock?acct=uAnn1 <$T/k1" >/dev/null; cp -p $S/SNES/made-up.sfc $T/l.sfc; cat $T/l.sfc > $S/SNES/made-up.sfc; touch -d '2024-05-06 07:08:09' $S/SNES/made-up.sfc; echo "Ann's own" > $R/uAnn1/Games/SNES/made-up.sfc   # (both files of that name written this very moment: CI, 2026-12-15, hers was lost)
o=$(in_ uAnn1 1; t WAIT); A=$R/uAnn1/Games
ok "5. room again: the library moved at the next sign-in, marked, bound over /home/rudolf/Games" "$(grep -q '^uAnn1 41001 [0-9]*$' $L && bound uAnn1 && echo 1)" "$o $(cat $L 2>&1) $(hl | tail -3)"
ok "6. ...every file in ~/Games as it was (bytes), the hidden one and the one only the desktop's user could read too" "$(sed '/SNES.made-up.sfc$/d' $T/lib.sums > $T/l2 && (cd $A && sha256sum --quiet -c $T/l2) && echo 1)" "$(cd $A && sha256sum -c $T/l2 2>&1 | grep -v OK)"
ok "7. ...Ann's own file of the same name stays, the library's beside it, its time kept" "$([ "$(cat $A/SNES/made-up.sfc)" = "Ann's own" ] && cmp -s $S/SNES/made-up.sfc "$A/SNES/made-up (Emu library).sfc" && [ "$(stat -c %Y "$A/SNES/made-up (Emu library).sfc")" = "$(stat -c %Y $S/SNES/made-up.sfc)" ] && [ -f $A/Wine/w.exe ] && echo 1)" "$(ls -la $A/SNES)"
ok "8. ...all of it her own Linux user's (none root's), the link not copied, the hidden folder it was made in gone" "$([ -z "$(find $A ! -user 41001)" ] && [ ! -L $A/SNES/link.sfc ] && [ ! -e $A/SNES/link.sfc ] && [ ! -e $R/uAnn1/.games-fold ] && echo 1)" "$(find $A ! -user 41001; ls -la $R/uAnn1)"
ok "9. ...the shared library as it was: nothing deleted" "$( (cd $S && sha256sum --quiet -c $T/lib.sums) >/dev/null 2>&1 && [ -L $S/SNES/link.sfc ] && echo 1)"
ok "10. ...System health: how many files, and one kept beside" "$(hl | grep "library moved into the account uAnn1's home" | grep -q '7 files.*1 kept beside' && echo 1)" "$(hl | tail -2)"

# ---- the library from then on: her own
echo sav2 > $T/b
o=$(t "GET games/info" "POST fs/write?path=/home/rudolf/Games/SNES/Saves/new.sav <$T/b" "GET fs/list?path=/home/rudolf/Games/DS")
ok "11. games/info says it is her own, with the consoles' folders made as her user; a save through the old path is in her home" "$(hs "$o" '"own":true' && ! hs "$o" '"move"' && [ "$(stat -c %u $A/MD/Saves)" = 41001 ] && [ "$(stat -c %u $A/NES/States)" = 41001 ] && [ "$(cat $A/SNES/Saves/new.sav)" = sav2 ] && [ ! -e $S/SNES/Saves/new.sav ] && hs "$o" 'large.nds' && echo 1)" "$o"
mkdir -p /media/sdb1; head -c 5000 /dev/urandom > /media/sdb1/stick.sfc; head -c 4000 /dev/urandom > "$T/in zip.gbc"; (cd $T && zip -q /media/sdb1/pack.zip "in zip.gbc"); chmod 755 /media/sdb1; chmod 644 /media/sdb1/*
ln -s /etc $A/N64.evil; rm -rf $A/GB; ln -s /etc $A/GB; chown -h 41001:41001 $A/GB   # (a link where games are written: root would follow it)
printf '/media/sdb1/stick.sfc\n/media/sdb1/pack.zip\n' > $T/games; o=$(t "POST games/import <$T/games"); i=0; while [ ! -e /run/rudolf/job.status ] && [ $i -lt 60 ]; do nap 0.2; i=$((i+1)); done
ok "12. games added: into her library, done as her user (a link planted there to /etc gets nothing: never root)" "$(cmp -s /media/sdb1/stick.sfc $A/SNES/stick.sfc && [ "$(stat -c %u $A/SNES/stick.sfc)" = 41001 ] && [ ! -e "/etc/in zip.gbc" ] && [ ! -e $S/SNES/stick.sfc ] && echo 1)" "$o $(cat /run/rudolf/job.log)"
rm $A/GB $A/N64.evil; t "GET games/info" >/dev/null; o=$(t "POST games/import <$T/games"); i=0; while [ ! -e /run/rudolf/job.status ] && [ $i -lt 60 ]; do nap 0.2; i=$((i+1)); done
ok "13. ...one in a ZIP too (unpacked in her own folder, nothing left of it)" "$(cmp -s "$T/in zip.gbc" "$A/GB/in zip.gbc" && [ ! -e $A/.unzip ] && echo 1)" "$(cat /run/rudolf/job.log)"
# (5 s: the last step takes what was changed up to 3 s before; with 3 s here, on a fast runner, 5's made-up.sfc still counted: late=4, 2026-12-25)
nap 5; echo save-2 > $S/SNES/Saves/made-up.sav; echo other > $S/SNES/late.srm; echo bob-2 > $S/DS/States/bob.st1
touch $A/DS/States/bob.st1   # (hers, saved this very moment: it must stay)
o=$(t "LATE uAnn1 SNES/Saves/made-up.sav")   # (the save: as the move put it there)
ok "14. what was saved in the shared library while it moved is brought over at the end: over the copy just made, a new file, and beside a file of hers, even one saved that moment" "$(hs "$o" 'LATE 0 late=3' && [ "$(cat $A/SNES/Saves/made-up.sav)" = save-2 ] && [ "$(cat $A/SNES/late.srm)" = other ] && [ "$(cat $A/DS/States/bob.st1)" = bob-state ] && [ "$(cat "$A/DS/States/bob (Emu library).st1")" = bob-2 ] && echo 1)" "$o $(ls -la $A/SNES/Saves $A/DS/States)"
mv $R/uAnn1/Games $R/uAnn1/OldGames; o=$(t "GET games/info")
ok "15. her Games folder renamed while signed in: a new one is the library (never the shared one in its place)" "$(hs "$o" '"own":true' && bound uAnn1 && [ -d $R/uAnn1/Games/SNES ] && [ ! -e $R/uAnn1/Games/SNES/stick.sfc ] && echo 1)" "$o"
rm -rf $R/uAnn1/Games; ln -s /etc $R/uAnn1/Games; o=$(t "GET games/info" "POST games/import <$T/games")
ok "16. ...a link in its place: refused (409), nothing bound, nothing made there" "$([ "$(echo "$o" | grep -c ' 409 ')" = 2 ] && [ ! -e /etc/SNES ] && echo 1)" "$o"
rm $R/uAnn1/Games; mv $R/uAnn1/OldGames $R/uAnn1/Games; t "GET games/info" >/dev/null
o=$(t "POST home/lock?acct=uAnn1")
ok "17. signed out: unbound, the shared library there again, her own unreadable (names too)" "$([ "$(stat -c %d:%i /home/rudolf/Games)" = "$(stat -c %d:%i $S)" ] && [ ! -e $R/uAnn1/Games ] && ! hs "$o" 'still open' && echo 1)" "$o $(ls $R/uAnn1 | head -3)"
o=$(in_ uAnn1 1; t "GET games/info"); ok "18. the next sign-in: bound at once, not moved again" "$(bound uAnn1 && hs "$o" '"own":true' && [ "$(hl | grep -c "library moved into the account uAnn1's home")" = 1 ] && echo 1)" "$o"
t "POST home/lock?acct=uAnn1" >/dev/null

# ---- nobody and Guest: the shared library, as before
: > /run/rudolf/guest-session; rm -rf $S/N64 $S/MD; ln -s /etc $S/N64; sed 's/^rudolf:x:1000:/rudolf:x:41777:/' /etc/passwd > $T/pw2; cp /etc/passwd $T/pw1; cat $T/pw2 > /etc/passwd   # (GitHub's runner: a user rudolf of another number)
o=$(t "GET games/info"); ok "19. Guest: the shared library (not an account's), its missing folders made, the desktop user's and its group's, nothing through a link there" "$(hs "$o" '"own":false' && [ "$(stat -c %u:%g:%a $S/MD/Saves)" = 1000:1000:2775 ] && [ -d $S/NES/Saves ] && [ -L $S/N64 ] && [ ! -e /etc/x ] && echo 1)" "$o $(ls -la $S $S/MD)"; cat $T/pw1 > /etc/passwd; rm $S/N64; rm -f /run/rudolf/guest-session
nap 4.5; o=$(in_ uAnn1 1; t WAIT "POST home/lock?acct=uAnn1")
ok "20. Bob has not moved yet: the shared library is not deleted, however long after Ann" "$([ -f $S/DS/large.nds ] && echo 1)" "$(find $S -type f)"

# ---- Bob: what he finds planted in his own home
in_ uBob2 2 >/dev/null; t WAIT "POST home/lock?acct=uBob2" >/dev/null; sed -i /uBob2/d $L; t "POST home/unlock?acct=uBob2 <$T/k2" >/dev/null
rm -rf $R/uBob2/Games $R/uBob2/.games-fold; ln -s /etc $R/uBob2/.games-fold; n=$(ls -A /etc | wc -l); o=$(in_ uBob2 2; t WAIT)
ok "21. a link where the move keeps its copy: nothing written through it, said, not switched" "$(! grep -q uBob2 $L && [ "$(ls -A /etc | wc -l)" = $n ] && hl | tail -1 | grep -q 'is in the way' && echo 1)" "$o $(hl | tail -1)"
t "POST home/lock?acct=uBob2" "POST home/unlock?acct=uBob2 <$T/k2" >/dev/null; rm $R/uBob2/.games-fold; echo file > $R/uBob2/Games; chown 41002 $R/uBob2/Games; t "POST home/lock?acct=uBob2" >/dev/null
o=$(in_ uBob2 2; t WAIT); ok "22. a file named Games in his home: said, not touched, not switched" "$([ "$(cat $R/uBob2/Games)" = file ] && ! grep -q uBob2 $L && hl | tail -1 | grep -q 'is not a folder' && echo 1)" "$(hl | tail -1)"
rm $R/uBob2/Games; t "POST home/lock?acct=uBob2" >/dev/null
o=$(in_ uBob2 2; t WAIT); B=$R/uBob2/Games
ok "23. Bob's own move: the shared library's files, none of Ann's (her ZIP's game, her save)" "$(grep -q '^uBob2 41002 ' $L && bound uBob2 && cmp -s $S/DS/large.nds $B/DS/large.nds && [ "$(cat $B/SNES/Saves/made-up.sav)" = save-2 ] && [ ! -e "$B/GB/in zip.gbc" ] && [ ! -e $B/SNES/Saves/new.sav ] && [ -z "$(find $B ! -user 41002)" ] && echo 1)" "$o $(find $B) $(hl | tail -1)"
p=$(t PRELOCK | cut -d' ' -f2); kill -0 $p 2>/dev/null; r0=$?; t "POST home/lock?acct=uBob2" >/dev/null; kill -0 $p 2>/dev/null; r=$?
ok "24. a move under way at a sign-out is stopped first (its process ended)" "$([ -n "$p" ] && [ $r0 = 0 ] && { [ $r != 0 ] || grep -qs '^State:.Z' /proc/$p/status; } && echo 1)" "$p $r0 $r"
[ -f $S/DS/large.nds ] && r=1 || r=0; nap 1.2; echo guest > $S/SNES/guest.sav; chown 1000:1000 $S/SNES/guest.sav; nap 4.5
printf 'uAnn1 41001\nuBob2 41002\n-uGone 41009\nuCat3 41003\n' > $T/map; in_ uBob2 2 >/dev/null; t WAIT "POST home/lock?acct=uBob2" >/dev/null
ok "25. every account moved, but not yet the days after it; then a new account not moved: nothing deleted" "$([ $r = 1 ] && [ -f $S/DS/large.nds ] && echo 1)"
printf 'uAnn1 41001\nuBob2 41002\n-uGone 41009\n' > $T/map; cp $L $T/l.keep; in_ uBob2 2 >/dev/null; t WAIT >/dev/null
ok "26. every account moved and the days passed: the shared library deleted, but not what came after (Guest's save), nor the link's target" "$([ ! -e $S/DS/large.nds ] && [ ! -e $S/DC ] && [ "$(cat $S/SNES/guest.sav)" = guest ] && [ -s /etc/shadow ] && hl | grep 'old shared game library was deleted' | grep -q 'added to it since then were left' && echo 1)" "$(find $S) $(hl | tail -2)"
ok "27. ...and Bob's own is whole, bound" "$(bound uBob2 && [ "$(stat -c %s $B/DS/large.nds)" = 30000000 ] && echo 1)" "$(find $B)"
t "POST home/lock?acct=uBob2" >/dev/null
# ---- an account made again under the same name is not a moved one; a new account with an empty shared library has its own at once
rm -f $S/SNES/guest.sav $S/SNES/link.sfc; printf 'uAnn1 41001\nuBob2 41002\nuCat3 41003\n' > $T/map; echo 'uCat3 41008 1' >> $L
o=$(in_ uCat3 3; t "GET games/info")
ok "28. a new account, nothing in the shared library: its own at once (an old line under its name with another user's number is not its)" "$(grep -q '^uCat3 41003 ' $L && [ "$(grep -c uCat3 $L)" = 1 ] && bound uCat3 && hs "$o" '"own":true' && [ "$(stat -c %u $R/uCat3/Games)" = 41003 ] && echo 1)" "$o $(cat $L)"
t "POST home/lock?acct=uCat3" >/dev/null
for m in /home/acct41001 /home/acct41002 /home/acct41003; do umount $m 2>/dev/null; done; umount -l /home/rudolf /home /persist /etc/passwd /etc/group /etc/shadow 2>/dev/null; rm -rf $T
echo "$((N-F))/$N passed"; [ $F = 0 ]
