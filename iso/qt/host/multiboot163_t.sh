#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 12, item 1): choosing the system at start-up, whatever is on the computer -- rudolfd's bootmenu
# lists every other operating system the firmware can start (Windows, a Linux, another), on whichever drive, and "next" makes
# one of them start once at the next restart (BootNext), as "Restart into Windows" did for Windows only. The firmware's own
# entries as a computer with Windows, two Linux systems on another drive, Haiku and Rudolf OS has them, with a USB stick, a
# UEFI shell and a vendor's diagnostics beside them; the variables a folder of the test's own (fixtures/bootapi.c).
#   sh multiboot163_t.sh     (gcc and python3)
HERE=$(cd "$(dirname "$0")" && pwd); W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; P=0; F=0
ok() { if [ "$2" = 1 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1 - $(echo "$3" | head -c 1200)"; fi; }
command -v gcc >/dev/null && command -v python3 >/dev/null || { echo "SKIP: needs gcc and python3"; exit 0; }
mkdir -p $W/efi/efivars
gcc -O1 -w -DEFIV="\"$W/efi/efivars\"" -DEFIDIR="\"$W/efi\"" -o $W/t $HERE/fixtures/bootapi.c -lz 2>$W/cc || { tail -5 $W/cc; echo "FAIL build"; exit 1; }
python3 - $W/efi/efivars <<'X'
import sys,struct
d=sys.argv[1]; G='8be4df61-93ca-11d2-aa0d-00e098032b8c'
def var(n,b): open(f'{d}/{n}-{G}','wb').write(struct.pack('<I',7)+b)
def node(t,s,b): return bytes([t,s])+struct.pack('<H',len(b)+4)+b
hd=lambda k: node(4,1,struct.pack('<IQQ',k,2048,204800)+bytes(16)+bytes([2,2]))
fil=lambda p: node(4,4,(p+'\0').encode('utf-16-le')); end=bytes([0x7f,0xff,4,0])
def opt(t,p,a=1): return struct.pack('<IH',a,len(p))+(t+'\0').encode('utf-16-le')+p
var('Boot0000',opt('Windows Boot Manager',hd(1)+fil('\\EFI\\Microsoft\\Boot\\bootmgfw.efi')+end))
var('Boot0001',opt('Rudolf OS',hd(2)+fil('\\EFI\\BOOT\\BOOTX64.EFI')+end))
var('Boot0002',opt('ubuntu',hd(1)+fil('\\EFI\\ubuntu\\shimx64.efi')+end))
var('Boot0003',opt('Fedora',hd(1)+fil('\\EFI\\fedora\\shimx64.efi')+end))
var('Boot0004',opt('UEFI: USB DISK 3.0',node(3,5,bytes([2,0]))+end))
var('Boot0005',opt('UEFI Shell',hd(1)+fil('\\EFI\\tools\\shellx64.efi')+end))
var('Boot0006',opt('Dell Diagnostics',hd(1)+fil('\\EFI\\Dell\\diags.efi')+end))
var('Boot0007',opt('Haiku',hd(3)+fil('\\EFI\\haiku\\haiku_loader.efi')+end,0))
var('Boot0008',opt('Linux Boot Manager',hd(4)+fil('/EFI/systemd/systemd-bootx64.efi')+end))
var('BootOrder',struct.pack('<6H',1,0,2,4,5,3)); var('BootCurrent',struct.pack('<H',1))
X
t() { $W/t "$@"; }
o=$(t 'GET ?'); sy=$(echo "$o" | sed 's/.*"systems":\(\[[^]]*\]\).*/\1/')
ok "1. every other system is listed: Windows, both Linux systems, systemd-boot's, and Haiku -- in the firmware's order, then the rest" "$([ "$sy" = '[{"n":"0000","kind":"windows","title":"Windows Boot Manager"},{"n":"0002","kind":"linux","title":"ubuntu"},{"n":"0003","kind":"linux","title":"Fedora"},{"n":"0007","kind":"other","title":"Haiku"},{"n":"0008","kind":"linux","title":"Linux Boot Manager"}]' ] && echo 1)" "$sy"
ok "2. ...and not this system (the entry it started from), the USB stick, the firmware's shell or the vendor's diagnostics" "$(! echo "$sy" | grep -q -E 'Rudolf|USB|Shell|Diagnostics' && echo 1)" "$sy"
ok "3. the Windows list stays as it was (the native desktop's power menu reads it)" "$(echo "$o" | grep -q '"windows":\[{"n":"0000","title":"Windows Boot Manager"}\]' && echo 1)" "$o"
o=$(t 'POST next?n=0002'); bn=$(od -An -tx1 $W/efi/efivars/BootNext-8be4df61-93ca-11d2-aa0d-00e098032b8c 2>/dev/null | tr -d ' \n')
ok "4. Restart into ubuntu: BootNext names its entry, once (the firmware's own attribute and the entry's number)" "$(echo "$o" | grep -q '^HTTP/1.1 200.*"ubuntu starts at the next restart"' && [ "$bn" = 070000000200 ] && echo 1)" "$o $bn"
rm -f $W/efi/efivars/BootNext-*
o=$(t 'POST next?n=0001' 'POST next?n=0004' 'POST next?n=0005' 'POST next?n=0006' 'POST next?n=00FF' 'POST next?n=zz' 'GET next?n=0002')
ok "5. refused: this system, the USB stick, the shell, the diagnostics, an entry not there, a number that is not one, and GET" "$([ "$(echo "$o" | grep -c '^HTTP/1.1 400')" = 7 ] && [ ! -e $W/efi/efivars/BootNext-8be4df61-93ca-11d2-aa0d-00e098032b8c ] && echo 1)" "$o"
o=$(t 'POST windows?n=0000'); ok "6. Restart into Windows works as before" "$(echo "$o" | grep -q '^HTTP/1.1 200' && echo 1)" "$o"
rmdir $W/efi/efivars 2>/dev/null; rm -rf $W/efi; o=$(t 'GET ?' 'POST next?n=0002')
ok "7. a computer started in BIOS mode: no list, and nothing to choose" "$(echo "$o" | sed -n 1p | grep -q '"uefi":false}$' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 409' && echo 1)" "$o"
echo "$P/$((P+F)) passed"; [ $F = 0 ]
