#!/bin/sh
# 1.5.6 (1.5.5's plan item 4): storage-measure, what fills the disk, on a stand-in tree: each line counts its own
# folders once (an account's Downloads is the downloads store, measured on its own; Steam's games are taken out of
# the Linux apps), per account, and the answer is valid JSON.   sh storage_t.sh   (needs python3)
# 1.6.4 (the functions check's F1): each file counted once, whatever names lead to it. All of it is run a second time with BusyBox's
# sh, du, awk and xargs, the image's own (BUSYBOX=/path, else the busybox on the PATH; without one it says so).
HERE=$(cd "$(dirname "$0")" && pwd); S=$HERE/../../sys/root/usr/lib/rudolf/storage-measure; T=$(mktemp -d); trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
run() { if [ -n "$STORAGE_BB" ]; then PATH=$STORAGE_BB sh $S "$1"; else sh $S "$1"; fi; }
mb() { mkdir -p "$(dirname "$1")"; dd if=/dev/urandom of="$1" bs=1048576 count=$2 2>/dev/null; }
P=$T/persist; H=$T/home; FP=$T/flatpak; DL=$T/dlstore
mb $P/accounts/ann1/Documents/a.bin 3; mb $P/accounts/ann1/Pictures/b.bin 2; mb $P/accounts/ann1/.Trash/old.bin 4
mb $P/accounts/bob2/Documents/c.bin 1
mb $DL/ann1/big.iso 5; mb $DL/top.deb 1
mb $P/accounts/ann1/Downloads/disc.iso 2   # an account's own Downloads (1.5.6: in its folder on the disk)
mb $FP/app/x.bin 2; mb $H/.var/app/com.discordapp.Discord/d.bin 1
mb $H/.var/app/com.valvesoftware.Steam/.local/share/Steam/steamapps/common/AmongUs/g.bin 6; mb $H/.var/app/com.valvesoftware.Steam/.local/share/Steam/ubuntu12_32/s.bin 1
mb $T/vault/debian/usr/x.bin 3; ln -s $T/vault/debian $P/debian
mb $H/Games/rom.bin 1; mb $P/accounts/ann1/Games/SNES/own.sfc 3; mb $P/accounts/bob2/Games/Wine/w.bin 1; mb $P/ai/model.gguf 2; mb $P/os/a/sys.img 2
# 1.6.4: what else is in an account's folder, each on its own line: a program's folder, apps' settings, Windows apps, the account's own Linux apps and Steam
mb $P/accounts/ann1/Project/big.img 6; mb $P/accounts/ann1/.config/app/c.bin 2; mb $P/accounts/ann1/.wine/drive_c/w.bin 3
mb $P/accounts/ann1/.var/app/org.x.App/d.bin 2; mb $P/accounts/ann1/.var/app/com.valvesoftware.Steam/.local/share/Steam/steamapps/common/G/g.bin 5
STORAGE_PERSIST=$P STORAGE_HOME=$H STORAGE_FLATPAK=$FP STORAGE_DL=$DL run $T/out.json
J=$T/out.json
ok "it writes valid JSON" "$(python3 -c "import json;json.load(open('$J'))" 2>/dev/null && echo 1)" "$(cat $J)"
v() { python3 -c "import json,sys;d=json.load(open('$J'));x=d$1;print(round(x/1048576,1))"; }
near() { python3 -c "import sys;sys.exit(0 if abs($1-$2)<=0.1 else 1)"; }
near $(v "['items']['files']") 6 && ok "files: the accounts' Desktop, Documents, Pictures, Music and Videos only (3 + 2 + 1 MiB)" 1 || ok "files" 0 "$(v "['items']['files']")"
near $(v "['items']['home']") 7 && ok "home: the accounts' other folders (a program's 6 MiB, and 1 MiB of another program's in Games), Emu's games aside" 1 || ok "home" 0 "$(v "['items']['home']")"
near $(v "['items']['appdata']") 2 && near $(v "['items']['wine']") 3 && ok "appdata: an account's hidden folders (2 MiB); wine: its Windows apps (3 MiB)" 1 || ok "appdata/wine" 0 "$(v "['items']['appdata']") $(v "['items']['wine']")"
near $(v "['items']['trash']") 4 && ok "trash: the accounts' .Trash (4 MiB)" 1 || ok "trash" 0 "$(v "['items']['trash']")"
near $(v "['items']['downloads']") 8 && ok "downloads: the account's Downloads and the store (2 + 5 + 1 MiB)" 1 || ok "downloads" 0 "$(v "['items']['downloads']")"
near $(v "['items']['steam']") 11 && ok "steam: Steam's games, the shared home's and an account's own (6 + 5 MiB)" 1 || ok "steam" 0 "$(v "['items']['steam']")"
near $(v "['items']['flatpak']") 6 && ok "flatpak: the apps and their data without Steam's games (2 + 1 + 1 MiB, and an account's own 2)" 1 || ok "flatpak" 0 "$(v "['items']['flatpak']")"
near $(v "['items']['debian']") 3 && ok "debian: through its link (3 MiB)" 1 || ok "debian" 0 "$(v "['items']['debian']")"
near $(v "['items']['games']") 4 && near $(v "['items']['ai']") 2 && near $(v "['items']['updates']") 2 && ok "Emu's games (the shared library and an account's own: 1 + 3 MiB), Blitzen's model, the system's slots" 1 || ok "games/ai/updates" 0 "$(cat $J)"
ok "each account on its own (ann: 5 MiB of files, 6 of other folders, 2 of apps' data, 3 of Windows apps, 2 of Linux apps, 5 of Steam, 3 of Emu, 4 in the Trash, 2 in Downloads; bob: 1 and 1)" "$(python3 -c "
import json;d=json.load(open('$J'));a={x['id']:x for x in d['accounts']};m=lambda b:round(b/1048576,1)
A=a['ann1'];print(1 if [m(A[k]) for k in ('files','home','appdata','wine','linux','steam','games','trash','downloads')]==[5,6,2,3,2,5,3,4,2] and m(a['bob2']['files'])==1 and m(a['bob2']['home'])==1 else 0)")" "$(cat $J)"
ok "the disk's size and free space are there" "$(python3 -c "import json;d=json.load(open('$J'))['disk'];print(1 if d['total']>0 and d['free']>0 and d['used']>0 else 0)")"
ok "nothing is counted twice: the lines add up to what was written (58 MiB)" "$(python3 -c "
import json;d=json.load(open('$J'))['items'];print(1 if abs(sum(v for k,v in d.items() if k!='rest')/1048576-58)<=0.6 else 0)")" "$(cat $J)"
# the shared home being an account's own folder (a signed-in account's bind): its Linux apps are not counted a second time
ln -s $P/accounts/ann1 $T/hlink; STORAGE_PERSIST=$P STORAGE_HOME=$T/hlink STORAGE_FLATPAK=$FP STORAGE_DL=$DL run $T/out.json
near $(v "['items']['steam']") 5 && near $(v "['items']['flatpak']") 4 && ok "the shared home is an account's folder: its Steam and Linux apps counted once (5 and 2 + 2 MiB)" 1 || ok "the shared home is an account's folder" 0 "$(cat $J)"
# F1: the parts added up to 106.5 GB with 97.9 GB used. An account whose Steam has its folder under both its names (its app makes data a
# link to .local/share), and files with a second name in another part (hard links, on the disk under $T)
Q=$T/p2; A=$Q/accounts/cat3; ST=$A/.var/app/com.valvesoftware.Steam; mb $ST/.local/share/Steam/steamapps/common/G/g.bin 5; mb $ST/.local/share/Steam/logs/l.bin 1; ln -s .local/share $ST/data
mb $A/.var/app/org.x.App/d.bin 2; mb $A/Documents/film.bin 4; mb $A/Tools/t.bin 3; mb $A/.cache/c.bin 2; mb $A/loose.bin 1; mb $T/fp2/repo/o.bin 3; mkdir -p $T/fp2/app $A/.Trash $T/dl2
ln $A/Documents/film.bin $A/Tools/film.bin; ln $A/Documents/film.bin $A/.Trash/film.bin; ln $A/.cache/c.bin $A/Tools/c.bin; ln $T/fp2/repo/o.bin $T/fp2/app/o.bin; ln $A/loose.bin $T/dl2/loose.bin
# (names that hold a new line and what looks like du's own answer; a folder of thousands of loose files)
NL=$(printf 'odd\n999999\t/x'); mb "$A/$NL/n.bin" 2; mb "$A/.$NL/h.bin" 1; (cd $A && i=0; while [ $i -lt 3000 ]; do : > "loose-file-number-$i.txt"; i=$((i+1)); done)
STORAGE_PERSIST=$Q STORAGE_HOME=$T/nohome STORAGE_FLATPAK=$T/fp2 STORAGE_DL=$T/dl2 run $T/out2.json; J=$T/out2.json
near $(v "['items']['steam']") 5 && near $(v "['items']['flatpak']") 6 && ok "F1: Steam's games counted once though its folder has two names (5 MiB), and the other Linux apps not made less by it (3 + 1 + 2)" 1 || ok "F1: Steam's folder with two names" 0 "$(cat $J)"
near $(v "['items']['files']") 4 && near $(v "['items']['trash']") 0 && ok "F1: a file in Documents, the Trash and another folder is Documents' (4 MiB), and nobody else's" 1 || ok "F1: a file with three names" 0 "$(cat $J)"
near $(v "['items']['appdata']") 3 && near $(v "['items']['home']") 5.2 && near $(v "['items']['downloads']") 1 && ok "F1: ...one in an app's folder and another folder is the app's; one in Downloads' store too is Downloads'; odd names are counted under their own part" 1 || ok "F1: the other parts" 0 "$(cat $J)"
W=$(du -sxk $Q $T/fp2 $T/dl2 | awk '{ t += $1 } END { print t / 1024 }')
ok "F1: the parts add up to what the disk holds ($W MiB)" "$(python3 -c "
import json;d=json.load(open('$J'))['items'];s=sum(v for k,v in d.items() if k!='rest')/1048576;print(1 if abs(s-$W)<=0.1 else 0)")" "$(cat $J)"
ok "nothing is left beside the answer" "$([ -z "$(ls $T | grep 'json\.')" ] && echo 1)" "$(ls $T)"
echo "$((N-F))/$N passed"; [ $F = 0 ] || exit 1
[ -z "$STORAGE_BB" ] || exit 0
B=${BUSYBOX:-$(command -v busybox)}; [ -x "$B" ] || { echo "(no busybox: not run with the image's own tools)"; [ -z "$BUSYBOX" ]; exit; }
echo "--- again with BusyBox's tools ($B)"; mkdir $T/bb; for a in sh du awk xargs mktemp tr basename df tail grep date mv rm; do ln -s "$B" $T/bb/$a; done
STORAGE_BB=$T/bb "$B" sh "$0"
