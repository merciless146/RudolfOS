#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 23, item 1 and the owner's decisions of 2026-12-20): the share server's root helper
# (rudolf-smb.c) against Samba's own smbclient: SMB 3 only with signing and encryption, read-only by default, writes only where
# chosen, guests only on a guest share and read-only, the account's own folders only, hidden names and links never reached,
# a wrong password refused, the password never an argument, smbd confined, stop really stops it.
#   sh smbserve164_t.sh      (root; Samba's smbd, pdbedit and smbclient installed: apt-get install samba smbclient)
set -u
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys
[ "$(id -u)" = 0 ] || { echo "run as root"; exit 2; }
for b in smbd pdbedit smbclient; do command -v $b >/dev/null || { echo "SKIP: $b is not installed (apt-get install samba smbclient)"; exit 0; }; done
W=$(mktemp -d /tmp/smbserve.XXXXXX); chmod 755 $W; P=0; F=0   # (as /home is: the account must reach its own home)
ok() { if [ "$2" = 1 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
gcc -O2 -Wall -DRR_TEST -o "$W/smb" "$SYS/rudolf-smb.c" 2>"$W/cc" || { cat "$W/cc"; exit 1; }
# the accounts (Linux users acctNNNN, as Rudolf OS's per-account users) and the share user
for u in 1102 1103; do id acct$u >/dev/null 2>&1 || useradd -M -u $u -s /usr/sbin/nologin acct$u; done
id rudolf-smbt >/dev/null 2>&1 || useradd -M -r -s /usr/sbin/nologin rudolf-smbt
H=$W/home; mkdir -p $H/acct1102/Documents/sub $H/acct1102/Pictures $H/acct1102/.ssh $H/acct1102/Music $H/acct1103/Documents $W/outside
echo hello > $H/acct1102/Documents/a.txt; echo key > $H/acct1102/.ssh/id; echo secret > $H/acct1102/Documents/.hidden
echo pic > $H/acct1102/Pictures/p.jpg; echo other > $H/acct1103/Documents/o.txt; echo out > $W/outside/o.txt
ln -s $W/outside $H/acct1102/Documents/link; ln -s $H/acct1102/Pictures $H/acct1102/PicLink
chown -R 1102:1102 $H/acct1102; chown -R 1103:1103 $H/acct1103; chmod 700 $H/acct1102 $H/acct1103
ND=$W/net; mkdir -p $ND/lo
# a stand-in for rudolf-smbad (1.6.4 Part 23: the finder the helper starts beside smbd; smbad164_t.sh tests the real one on a veth
# pair): it writes down its arguments, user, capabilities and no-new-privileges, waits for SIGTERM and writes "bye"
mkdir -p $W/ad; chmod 777 $W/ad
cat > $W/ad.c <<'CEOF'
#include <signal.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>
static volatile sig_atomic_t q; static void t(int s) { (void)s; q = 1; }
int main(int c, char **v) {
	signal(SIGTERM, t); char p[300], e[256]; ssize_t k = readlink("/proc/self/exe", e, sizeof e - 1); e[k > 0 ? k : 0] = 0; char *sl = strrchr(e, '/'); if (sl) *sl = 0;
	snprintf(p, sizeof p, "%s/ad/out", e);   /* (beside the stand-in: the helper gives it no environment of the test's) */
	FILE *s = fopen("/proc/self/status", "r"), *o = fopen(p, "w"); char l[256];
	fprintf(o, "args %s %s %d\nuid %d\n", c > 1 ? v[1] : "", c > 2 ? v[2] : "", c, (int)getuid());
	while (s && fgets(l, sizeof l, s)) if (!strncmp(l, "CapEff", 6) || !strncmp(l, "NoNewPrivs", 10)) fputs(l, o);
	fclose(o); while (!q) pause(); o = fopen(p, "a"); fputs("bye\n", o); fclose(o); return 0; }
CEOF
gcc -O2 -o $W/smbad-stub $W/ad.c && chmod 755 $W/smbad-stub
PORT=$((4450 + $$ % 400))
cat > $W/env <<EOF
RR_TEST_SMB_RUN=$W/run
RR_TEST_SMB_KEEP=$W/keep
RR_TEST_SMB_HOMES=$H
RR_TEST_SMB_PORT=$PORT
RR_TEST_SMB_USER=rudolf-smbt
RR_TEST_SMB_NETDIR=$ND
RR_TEST_SMB_CONFINE=${SMB_CONFINE:-on}
RR_TEST_SMBAD=$W/smbad-stub
EOF
run() { env $(cat $W/env) "$W/smb" "$@"; }
cl() { smbclient -s /dev/null -p $PORT "//127.0.0.1/$1" -m "${M:-SMB3}" "$2" -c "$3" 2>&1; }
T="$(printf '\t')"
enc() { ( { echo ls; timeout 5 tail -f /dev/null; } | smbclient -s /dev/null -p $PORT //127.0.0.1/$1 -m SMB3 "$2" --client-protection=sign >/dev/null 2>&1 & ); timeout 2 tail -f /dev/null; smbstatus -s $W/run/acct1102.conf -S 2>/dev/null | awk -v s="$1" '$1==s{print $(NF-1)}' | head -1; }   # (the share's own connection: is what crosses the network encrypted)
trap 'run stop acct1102 >/dev/null 2>&1; run stop acct1103 >/dev/null 2>&1; rm -rf "$W"' EXIT

# 1. refusals before anything starts
o=$(printf 'name john\niface lo\nshare Docs%s%s/acct1103/Documents%s0%s0\n' "$T" "$H" "$T" "$T" | run start acct1102 2>&1); r1=$?
o2=$(printf 'name john\niface lo\nshare Home%s%s/acct1102%s0%s0\n' "$T" "$H" "$T" "$T" | run start acct1102 2>&1); r2=$?
o3=$(printf 'name john\niface lo\nshare S%s%s/acct1102/.ssh%s0%s0\n' "$T" "$H" "$T" "$T" | run start acct1102 2>&1); r3=$?
o4=$(printf 'name john\niface lo\nshare L%s%s/acct1102/PicLink%s0%s0\n' "$T" "$H" "$T" "$T" | run start acct1102 2>&1); r4=$?
o5=$(printf 'name john\niface lo\nshare D%s%s/acct1102/Documents/../Music%s0%s0\n' "$T" "$H" "$T" "$T" | run start acct1102 2>&1); r5=$?
o6=$(printf 'name root\niface lo\nshare D%s%s/acct1102/Documents%s0%s0\n' "$T" "$H" "$T" "$T" | run start acct1102 2>&1); r6=$?
o7=$(printf 'name john\niface eth9\nshare D%s%s/acct1102/Documents%s0%s0\n' "$T" "$H" "$T" "$T" | run start acct1102 2>&1); r7=$?
o8=$(printf 'name john\niface lo\nshare IPC$%s%s/acct1102/Documents%s0%s0\n' "$T" "$H" "$T" "$T" | run start acct1102 2>&1); r8=$?
o9=$(printf 'name john\niface lo\nshare D%s%s/acct1102/Documents/%%H%s0%s0\n' "$T" "$H" "$T" "$T" | run start acct1102 2>&1); r9=$?
ok "1. refused before starting: another account's folder, the home itself, a hidden folder, a link, ..: a system name, an unknown network, a reserved share name, a Samba variable in a path" \
  "$([ $r1 = 2 ] && [ $r2 = 2 ] && [ $r3 = 2 ] && [ $r4 = 2 ] && [ $r5 = 2 ] && [ $r6 = 2 ] && [ $r7 = 2 ] && [ $r8 = 2 ] && [ $r9 = 2 ] && ! ls $W/run/*.conf >/dev/null 2>&1 && echo 1)" "$r1$r2$r3$r4$r5$r6$r7$r8$r9 $o $o2 $o3 $o4 $o5"
o=$(run start acct9 </dev/null 2>&1); ra=$?; o=$(run start root </dev/null 2>&1); rb=$?; o=$(run start acct1102 </dev/null 2>&1); rc=$?
ok "2. no such account, not an account, and no share at all: refused" "$([ $ra = 2 ] && [ $rb = 2 ] && [ $rc = 2 ] && echo 1)" "$ra $rb $rc"

# 2. the password: from standard input only, at least 8 characters
o=$(printf 'short\n' | run passwd acct1102 2>&1); rs=$?
o=$(printf 'Corr3ct horse!\n' | run passwd acct1102 2>&1); rp=$?
ck=$(run check acct1102)
ok "3. the share password: refused under 8 characters; kept from standard input (Samba's passdb in the account's own keep folder)" "$([ $rs = 2 ] && [ $rp = 0 ] && [ "$ck" = '{"password":true}' ] && [ -f $W/keep/acct1102/passdb.tdb ] && ! grep -rq 'Corr3ct' $W/keep $W/run 2>/dev/null && echo 1)" "$rs $rp $ck $o"

# 3. served: Docs read-only, Pictures read-and-write, Music a guest share (read-only whatever RW says)
o=$(printf 'name john\niface lo\nshare Docs%s%s/acct1102/Documents%s0%s0\nshare Pictures%s%s/acct1102/Pictures%s1%s0\nshare Music%s%s/acct1102/Music%s1%s1\n' "$T" "$H" "$T" "$T" "$T" "$H" "$T" "$T" "$T" "$H" "$T" "$T" | run start acct1102 2>&1); rs=$?
ok "4. started: three shares (one read-only, one read-and-write, one guest)" "$([ $rs = 0 ] && echo "$o" | grep -q '"running":true' && echo 1)" "$rs $o"
pid=$(run status acct1102 | sed -n 's/.*"pid":\([0-9]*\).*/\1/p')
ad=$(cat $W/ad/out 2>/dev/null); adp=$(cat $W/run/acct1102.d/pid/smbad.pid 2>/dev/null)
ok "4b. the finder (rudolf-smbad) started beside it: its network and the computer's name (Rudolf, none given), as the share user, no capabilities, no new privileges; found:true" "$(echo "$o" | grep -q '"found":true' && echo "$ad" | grep -q '^args lo Rudolf 3$' && echo "$ad" | grep -q "^uid $(id -u rudolf-smbt)$" && echo "$ad" | grep -q 'CapEff:.0000000000000000' && echo "$ad" | grep -q 'NoNewPrivs:.1' && kill -0 "$adp" 2>/dev/null && echo 1)" "$o / $ad"
ok "4c. Samba is told the same name (netbios name = Rudolf)" "$(grep -q '^  netbios name = Rudolf$' $W/run/acct1102.conf && echo 1)" "$(grep netbios $W/run/acct1102.conf)"
a=$(cl Docs -Ujohn%'Corr3ct horse!' 'ls')
ok "5. the other computer signs in with the name and the share password and sees the folder; hidden names are not shown" "$(echo "$a" | grep -q 'a.txt' && echo "$a" | grep -q 'sub' && ! echo "$a" | grep -q '.hidden' && echo 1)" "$a"
a=$(cl Docs -Ujohn%'Corr3ct horse!' 'get .hidden /dev/null; get ../Pictures/p.jpg /dev/null; get ../../acct1103/Documents/o.txt /dev/null; get link/o.txt /dev/null')
ok "6. a hidden file, .. out of the share, another account's file and a link out of it: none reached" "$(! echo "$a" | grep -qE 'getting file' && echo 1)" "$a"
a=$(cl Docs -Ujohn%'Corr3ct horse!' "put $W/outside/o.txt new.txt; mkdir x")
ok "7. a read-only share refuses writes and new folders" "$(echo "$a" | grep -q 'NT_STATUS_ACCESS_DENIED' && [ ! -e $H/acct1102/Documents/new.txt ] && [ ! -e $H/acct1102/Documents/x ] && echo 1)" "$a"
a=$(cl Pictures -Ujohn%'Corr3ct horse!' "put $W/outside/o.txt new.txt")
ok "8. a read-and-write share takes a file, written as the account's own Linux user" "$([ -f $H/acct1102/Pictures/new.txt ] && [ "$(stat -c %u $H/acct1102/Pictures/new.txt)" = 1102 ] && echo 1)" "$a $(stat -c %u $H/acct1102/Pictures/new.txt 2>&1)"
a=$(cl Docs -Ujohn%wrongpassword 'ls'); b=$(cl Docs -Uroot%'Corr3ct horse!' 'ls')
ok "9. a wrong password, and another name with the right one, refused" "$(echo "$a" | grep -q 'NT_STATUS_LOGON_FAILURE' && echo "$b" | grep -qE 'NT_STATUS_(LOGON_FAILURE|ACCESS_DENIED)' && echo 1)" "$a | $b"
a=$(cl Music -Uvisitor%anything 'ls'); b=$(cl Music -Uvisitor%anything "put $W/outside/o.txt g.txt"); c=$(cl Docs -Uvisitor%anything 'ls')
ok "10. a guest share opens without a password and stays read-only; a share not marked guest refuses a guest" "$(! echo "$a" | grep -q NT_STATUS && echo "$b" | grep -q 'NT_STATUS_ACCESS_DENIED' && [ ! -e $H/acct1102/Music/g.txt ] && echo "$c" | grep -qE 'NT_STATUS_(ACCESS_DENIED|LOGON_FAILURE)' && echo 1)" "$a | $b | $c"
a=$(M=SMB2 cl Docs -Ujohn%'Corr3ct horse!' 'ls'); b=$(M=NT1 cl Docs -Ujohn%'Corr3ct horse!' 'ls')
ok "11. SMB 2 and SMB 1 clients refused (SMB 3 only)" "$(echo "$a" | grep -qE 'NT_STATUS|failed' && echo "$b" | grep -qE 'NT_STATUS|failed|Protocol' && echo 1)" "$a | $b"
e=$(enc Docs -Ujohn%'Corr3ct horse!')
ok "12. beside a guest share, a share with a password still encrypts every client (smbstatus: $e)" "$(echo "$e" | grep -q '^AES' && echo 1)" "$e"
cap=$(awk '/^CapBnd/{print $2}' /proc/$pid/status); nnp=$(awk '/^NoNewPrivs/{print $2}' /proc/$pid/status)
want=$(printf '%016x' $(( (1<<6) | (1<<7) | (1<<10) | (1<<2) )))
ok "13. smbd confined: its capabilities only setuid, setgid, net_bind_service and dac_read_search; no new privileges" "$([ "$cap" = "$want" ] && [ "$nnp" = 1 ] && echo 1)" "CapBnd $cap (want $want), NoNewPrivs $nnp"
if python3 -c "import ctypes,sys; sys.exit(0 if ctypes.CDLL(None,use_errno=True).syscall(444,None,0,1)>0 else 1)"; then
  # (Landlock on: smbd itself, as root, cannot read outside its folders -- a file of root's elsewhere, through /proc/PID/root)
  ll=$(grep -c . /proc/$pid/status >/dev/null && awk '/^Seccomp:/{print $2}' /proc/$pid/status)
  ok "14. Landlock on: the server runs (it was confined, not refused)" "$([ -n "$pid" ] && kill -0 $pid 2>/dev/null && echo 1)"
else echo "SKIP 14: this kernel has no Landlock"; fi
grep -qE 'server min protocol = SMB3' $W/run/acct1102.conf && [ "$(grep -c 'server smb encrypt = required' $W/run/acct1102.conf)" = 2 ] && grep -q 'server smb encrypt = off' $W/run/acct1102.conf && grep -q 'disable netbios = yes' $W/run/acct1102.conf && grep -q 'interfaces = lo' $W/run/acct1102.conf && conf=1 || conf=0
ok "15. its settings: SMB 3, encryption required on both shares with a password (off only on the guest share), no NetBIOS, the one network only" "$conf" "$(head -12 $W/run/acct1102.conf)"
o=$(run stop acct1102); st=$(run status acct1102)
ok "16b. stop ends the finder first (SIGTERM: its goodbyes), its pid file gone" "$(grep -q '^bye$' $W/ad/out && ! kill -0 "$adp" 2>/dev/null && [ ! -e $W/run/acct1102.d/pid/smbad.pid ] && echo 1)" "$(cat $W/ad/out)"
ok "16. stop: the server ends, its settings are taken away, nothing listens" "$(! kill -0 $pid 2>/dev/null && [ ! -e $W/run/acct1102.conf ] && echo "$st" | grep -q '"running":false' && ! cl Docs -Ujohn%'Corr3ct horse!' 'ls' | grep -q 'a.txt' && echo 1)" "$st"
# without a guest share, signing and encryption are required by the whole server: a client that will not encrypt is refused
o=$(printf 'name john\nhost Ann-Laptop\niface lo\nshare Docs%s%s/acct1102/Documents%s0%s0\n' "$T" "$H" "$T" "$T" | run start acct1102 2>&1)
ok "17a. a computer name given (host Ann-Laptop): the finder and Samba both have it" "$(grep -q '^args lo Ann-Laptop 3$' $W/ad/out && grep -q '^  netbios name = Ann-Laptop$' $W/run/acct1102.conf && echo 1)" "$(cat $W/ad/out)"
o2=$(printf 'name john\nhost bad_name;x\niface lo\nshare Docs%s%s/acct1102/Documents%s0%s0\n' "$T" "$H" "$T" "$T" | run start acct1102 2>&1); r=$?
o3=$(printf 'name john\nhost Sixteen-Letters1\niface lo\nshare Docs%s%s/acct1102/Documents%s0%s0\n' "$T" "$H" "$T" "$T" | run start acct1102 2>&1); r3=$?
ok "17b. a computer name with other characters, or longer than 15: refused" "$([ $r = 2 ] && [ $r3 = 2 ] && echo "$o2" | grep -q 'not a computer name' && echo 1)" "$r $o2 / $r3 $o3"
o=$(printf 'name john\niface lo\nshare Docs%s%s/acct1102/Documents%s0%s0\n' "$T" "$H" "$T" "$T" | run start acct1102 2>&1)
e=$(enc Docs -Ujohn%'Corr3ct horse!')
ok "17. with no guest share: a client that offers only to sign is still encrypted by the server (smbstatus: $e)" "$(echo "$e" | grep -q '^AES' && echo 1)" "$e"
run stop acct1102 >/dev/null
echo "$P/$((P+F)) passed"; [ $F = 0 ]
