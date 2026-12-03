#!/bin/sh
# 1.6.3 (the owner, 2026-12-02, installing the Claude desktop app in the Linux terminal: "echo deb ... | sudo tee FILE" showed the
# password as it was typed, then "su: Authentication failure"; "This and any other terminal-based bugs needs to be fixed before
# promotion"): Debian's sudo stand-in (iso/sys/root/usr/lib/rudolf/debian-sudo) asks for the password on the terminal, so a command
# given input of its own works; what the terminal says for a command Debian does not have (debian-cnf, Debian's
# /usr/lib/command-not-found); and rudolf-debian keeping both current in a Debian set up by an older Rudolf OS (sudo_current,
# cnf_current, taken from rudolf-debian.c as they are).
# Real Debian 13: Debian's minimal image (as mkdebian.sh takes it: DEBIAN_ARTIFACTS, or cloned) with mkdebian.sh's own Rudolf OS
# settings, the password set as setup sets it (root's and rudolf's), a login shell as the Terminal starts it (-bash) on a real
# pseudo-terminal, typed at as a person types.   Needs root, git, python3, gcc.   sh debterm163_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in git python3 gcc; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; T=$(mktemp -d /tmp/debterm163.XXXXXX); R=$T/r
trap 'for m in dev/pts dev proc; do umount -l $R/$m 2>/dev/null; done; rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
SRC=${DEBIAN_ARTIFACTS:-$T/art}
if [ ! -f "$SRC/trixie/oci/blobs/rootfs.tar.gz" ]; then
	git clone -q --depth 1 --branch dist-amd64 --filter=blob:none --sparse https://github.com/debuerreotype/docker-debian-artifacts "$SRC" && git -C "$SRC" sparse-checkout set trixie || { echo "SKIP: Debian's image could not be fetched"; exit 0; }
fi
mkdir -p $R && tar -C $R --numeric-owner -xzf $SRC/trixie/oci/blobs/rootfs.tar.gz || { echo "FAIL the image"; exit 1; }
# mkdebian.sh's own settings (the part between "Rudolf OS settings" and the packing), run on it
python3 -I - $ISO/systools/mkdebian.sh $T/settings.sh <<'P'
import sys; s = open(sys.argv[1]).read(); a = s.index('# ---- Rudolf OS settings'); b = s.index('mkdir -p "$OUT"')
open(sys.argv[2], 'w').write('set -e\nVER=13\n' + s[a:b])
P
R=$R HERE=$ISO bash $T/settings.sh || { echo "FAIL mkdebian.sh's settings"; exit 1; }
PW='pw-t3st ü'; printf 'root:%s\nrudolf:%s\n' "$PW" "$PW" | chroot $R /usr/sbin/chpasswd || { echo "FAIL chpasswd"; exit 1; }
mount --bind /proc $R/proc && mount --bind /dev $R/dev && mount --bind /dev/pts $R/dev/pts || { echo "SKIP: cannot bind /proc and /dev"; exit 0; }
# a login shell on a pseudo-terminal, as rudolf; each step: text typed, then seconds to wait
cat > $T/drive.py <<'P'
import os, pty, sys, time, select, json
R = sys.argv[1]; steps = json.loads(sys.argv[2])
pid, fd = pty.fork()
if pid == 0:
    os.chroot(R); os.chdir('/home/rudolf'); os.setgid(1000); os.setgroups([1000, 27]); os.setuid(1000)
    os.environ.clear(); os.environ.update(HOME='/home/rudolf', USER='rudolf', LOGNAME='rudolf', TERM='xterm-256color', LANG='C.UTF-8', SHELL='/bin/bash',
        PATH='/usr/local/bin:/usr/bin:/bin:/usr/local/games:/usr/games')
    os.execv('/bin/bash', ['-bash'])
out = b''
def rd(t):
    global out; end = time.time() + t
    while time.time() < end:
        r, _, _ = select.select([fd], [], [], 0.1)
        if r:
            try: d = os.read(fd, 4096)
            except OSError: return
            if not d: return
            out += d
rd(1.5)
for text, t in steps: os.write(fd, text.encode()); rd(t)
os.write(fd, b'exit\n'); rd(1)
try: os.kill(pid, 9)
except OSError: pass
sys.stdout.write(out.decode('utf-8', 'replace'))
P
D() { python3 -I $T/drive.py $R "$1" | sed 's/\x1b\[[0-9;?]*[a-zA-Z]//g; s/\r//g'; }
o=$(D '[["echo hello | sudo tee /tmp/t1\n",2],["'"$PW"'\n",4],["echo C1=$(cat /tmp/t1) $?\n",1]]')
ok "1. the owner's case: \"echo ... | sudo tee FILE\": the password asked on the terminal, not shown, the file written from the pipe" "$(echo "$o" | grep -q '^C1=hello 0$' && ! echo "$o" | grep -q "Password: $PW" && ! echo "$o" | grep -q 'Authentication failure' && echo 1)" "$o"
o=$(D '[["printf \"b\\na\\n\" | sudo sort > /tmp/t2; sudo whoami < /dev/null; echo C2=$(cat /tmp/t2 | tr \"\\n\" ,)\n",2],["'"$PW"'\n",4],["'"$PW"'\n",4]]')
ok "2. input from a pipe and from a file (/dev/null) both reach the command, the password still the terminal's" "$(echo "$o" | grep -q '^root$' && echo "$o" | grep -q '^C2=a,b,$' && echo 1)" "$o"
o=$(D '[["sudo whoami\n",2],["'"$PW"'\n",4],["sudo ls -d /root | cat\n",2],["'"$PW"'\n",4],["sudo echo \"it'"'"'s\" a\\ b \"$HOME\"\n",2],["'"$PW"'\n",4]]')
ok "3. as before: a plain command, its output into a pipe, arguments quoted as typed (\"it's\", a\\ b, \$HOME of the caller)" "$(echo "$o" | grep -q '^root$' && echo "$o" | grep -q '^/root$' && echo "$o" | grep -q "^it's a b /home/rudolf$" && echo 1)" "$o"
o=$(D '[["sudo -u nobody whoami\n",2],["'"$PW"'\n",4],["sudo -i\n",2],["'"$PW"'\n",4],["echo C4=$(whoami):$PWD\n",1],["exit\n",1],["echo \"'"$PW"'\" | sudo -S whoami\n",4],["sudo -n true; echo C5=$?\n",2]]')
ok "4. the options people type: -u USER (runuser), -i (root's login shell, its home), -S (the password from standard input), -n (refused: a password is needed)" "$(echo "$o" | grep -q '^nobody$' && echo "$o" | grep -q '^C4=root:/root$' && echo "$o" | grep -q '^C5=1$' && echo "$o" | grep -q 'a password is required' && echo 1)" "$o"
o=$(D '[["sudo sh -c \"command -v useradd; command -v dpkg-reconfigure\"\n",2],["'"$PW"'\n",4]]')
ok "4b. root's PATH (sbin too, as Debian's sudo): sudo useradd, sudo dpkg-reconfigure are found" "$(echo "$o" | grep -q '^/usr/sbin/useradd$' && echo "$o" | grep -q '^/usr/sbin/dpkg-reconfigure$' && echo 1)" "$o"
o=$(D '[["sudo whoami; echo C6=$?\n",2],["wrong\n",5]]')
ok "5. a wrong password: refused (1), the command not run" "$(echo "$o" | grep -q '^C6=1$' && echo "$o" | grep -q 'Authentication failure' && ! echo "$o" | grep -q '^root$' && echo 1)" "$o"
o=$(D '[["setsid sh -c \"echo x | sudo true; echo C7=\\$?\" < /dev/null 2>&1 | cat\n",3]]')
ok "6. no terminal at all to ask on: said so (and how), not a hang, no password line" "$(echo "$o" | grep -q '^C7=1$' && echo "$o" | grep -q 'no terminal to ask the password on' && ! echo "$o" | grep -q '^\[sudo\]' && echo 1)" "$o"
o=$(D '[["curl -fsSL https://claude.ai/install.sh | bash\n",2],["vim notes.txt; echo C8=$?\n",2],["frobnicate\n",2],["ping -c1 x\n",2]]')
ok "7. a command Debian does not have: which package has it and how to install it (curl, vim, ping's iputils-ping), 127; an unknown one: \"command not found\"" "$(echo "$o" | grep -q "^Command 'curl' not found, but it can be installed with:$" && echo "$o" | grep -q '^  sudo apt update && sudo apt install curl$' && echo "$o" | grep -q 'sudo apt install vim$' && echo "$o" | grep -q '^C8=127$' && echo "$o" | grep -q '^frobnicate: command not found$' && echo "$o" | grep -q 'apt install iputils-ping$' && echo 1)" "$o"
# ---- (Part 21, the owner's choice) mkdebian.sh's "Debian's own packages" run on the same Debian: Debian's sudo, curl,
# ca-certificates, nano, less, and the stand-in handing over to Debian's sudo (cases 1-7 above are the stand-in's own, as a
# Debian set up by an older Rudolf OS still has it)
python3 -I - $ISO/systools/mkdebian.sh $T/pkgs.sh <<'P'
import sys; s = open(sys.argv[1]).read(); a = s.index("# ---- Debian's own packages"); b = s.index('# ---- Rudolf OS settings')
open(sys.argv[2], 'w').write('set -e\n' + s[a:b])
P
po=$(R=$R bash $T/pkgs.sh 2>&1); pr=$?
if [ $pr != 0 ] && echo "$po" | grep -q -E 'Temporary failure resolving|Could not resolve|Failed to fetch'; then
	echo "SKIP 13-17: no network for apt ($(echo "$po" | tail -1))"
else
ok "13. mkdebian.sh's packages install in the image: sudo, curl, ca-certificates, nano, less (sizes said), the apt lists dropped" "$([ $pr = 0 ] && for p in sudo curl ca-certificates nano less; do echo "$po" | grep -q "^  $p " || exit; done && [ -x $R/usr/bin/sudo ] && [ -u $R/usr/bin/sudo ] && [ -s $R/etc/ssl/certs/ca-certificates.crt ] && [ -z "$(ls $R/var/lib/apt/lists 2>/dev/null | grep -v -x -e lock -e partial -e auxfiles)" ] && [ ! -s $R/etc/resolv.conf ] && echo 1)" "$po"
o=$(D '[["echo hello | sudo tee /tmp/t13\n",2],["'"$PW"'\n",4],["echo C13=$(cat /tmp/t13) $?\n",1],["sudo -n whoami; echo C14=$?\n",2]]')
ok "14. the owner's case with Debian's own sudo (the stand-in hands over): asked on the terminal, not shown, the file written; then remembered (sudo -n works, no second password)" "$(echo "$o" | grep -q '^C13=hello 0$' && ! echo "$o" | grep -q "^$PW\$" && echo "$o" | grep -q '^root$' && echo "$o" | grep -q '^C14=0$' && echo 1)" "$o"
o=$(D '[["sudo -k; sudo whoami; echo C15=$?\n",2],["wrong\n",4],["\n",3],["\n",3]]')
ok "15. Debian's sudo: a wrong password refused, the command not run" "$(echo "$o" | grep -q -i 'sorry, try again\|incorrect password' && ! echo "$o" | grep -q '^root$' && echo 1)" "$o"
o=$(D '[["sudo -k; sudo sh -c \"command -v useradd\"\n",2],["'"$PW"'\n",4],["sudo -u nobody whoami\n",3]]')
ok "16. Debian's sudo: root's PATH (sbin), -u USER" "$(echo "$o" | grep -q '^/usr/sbin/useradd$' && echo "$o" | grep -q '^nobody$' && echo 1)" "$o"
o=$(D '[["curl --version | head -1; curl --version | grep -c \"^Protocols:.* https\"; nano --version | head -1; less --version | head -1; echo C17=$?\n",3]]')
ok "17. curl (with https), nano and less are there, so no command-not-found for them" "$(echo "$o" | grep -q '^curl [0-9]' && echo "$o" | grep -q '^1$' && echo "$o" | grep -q -i 'nano' && echo "$o" | grep -q '^less ' && echo "$o" | grep -q '^C17=0$' && ! echo "$o" | grep -q 'not found' && echo 1)" "$o"
fi
# ---- rudolf-debian at each start: sudo_current, cnf_current (taken from rudolf-debian.c) on a stand-in Debian
python3 -I - $ISO/sys/rudolf-debian.c $T/h.c "$T/d" "$ISO/sys/root/usr/lib/rudolf" <<'P'
import sys, re
s = open(sys.argv[1]).read(); out = ['#define _GNU_SOURCE', '#include <stdio.h>', '#include <stdlib.h>', '#include <string.h>', '#include <unistd.h>', '#include <fcntl.h>',
    '#include <sys/stat.h>', '#include <sys/mount.h>', '#include <sys/types.h>', '#include <errno.h>',
    '#define ROOT "%s"' % sys.argv[3], '#define SUDO_STANDIN "%s/debian-sudo"' % sys.argv[4], '#define CNF_SRC "%s/debian-cnf"' % sys.argv[4]]
def fn(name):
    i = s.index('\nstatic ', s.index(name + '(') - 80); i = s.index('static', i); j = s.index('\n}\n', i) + 3; return s[i:j]
out += ['static void mkdirs(const char *p, int m) { (void)p; (void)m; }', fn('char *slurp'), fn('int bindmnt'), fn('void sudo_current'), fn('void cnf_current'),
    'int main(void) { sudo_current(); cnf_current(); return 0; }']
open(sys.argv[2], 'w').write('\n'.join(out) + '\n')
P
gcc -O2 -Wall -o $T/h $T/h.c 2>$T/cc || { cat $T/cc; echo "FAIL build of sudo_current, cnf_current"; exit 1; }
SD=$T/d/usr/local/bin; CD=$T/d/usr/lib; NEW=$ISO/sys/root/usr/lib/rudolf
run() { unshare -m sh -c "mount --make-rprivate / && $T/h && cat $SD/sudo" 2>&1; }
# an older Rudolf OS's stand-in (1.5.x-1.6.2: su on standard input), and no command-not-found yet
mkdir -p $SD $CD; printf '#!/bin/sh\n# Rudolf OS: runs a command as root inside Debian (asks for the password chosen at setup).\nexec su root -s /bin/sh -c "exec $*"\n' > $SD/sudo
o=$(run); c1=$(cmp -s $CD/command-not-found $NEW/debian-cnf && echo same)
ok "8. a Debian set up by an older Rudolf OS: its sudo stand-in has the new one bound over it (read only), and command-not-found written" "$(echo "$o" | grep -q 'su asks for the password on its standard input' && [ "$c1" = same ] && [ -x $CD/command-not-found ] && echo 1)" "$(echo "$o" | head -3) / $c1"
printf '#!/bin/sh\necho mine\n' > $SD/sudo; printf '#!/bin/sh\necho debian-own\n' > $CD/command-not-found; o=$(run)
ok "9. a sudo and a command-not-found that are not Rudolf OS's (Debian's own, or the person's): left alone" "$([ "$o" = "$(printf '#!/bin/sh\necho mine')" ] && grep -q debian-own $CD/command-not-found && echo 1)" "$o"
echo keep > $T/elsewhere; rm -f $SD/sudo $CD/command-not-found; ln -s $T/elsewhere $SD/sudo; ln -s $T/elsewhere $CD/command-not-found; run >/dev/null
ok "10. links: never followed, never written through (the file they point to unchanged)" "$([ "$(cat $T/elsewhere)" = keep ] && [ -L $SD/sudo ] && [ -L $CD/command-not-found ] && echo 1)" "$(cat $T/elsewhere)"
rm -f $CD/command-not-found; sed '3d' $NEW/debian-cnf > $CD/command-not-found; run >/dev/null
ok "11. an older Rudolf OS command-not-found: replaced by the current one" "$(cmp -s $CD/command-not-found $NEW/debian-cnf && echo 1)"
ok "12. mkdebian.sh takes both from Rudolf OS's own files (one copy of each)" "$(grep -q 'install -m 755 "$HERE/sys/root/usr/lib/rudolf/debian-sudo" $R/usr/local/bin/sudo' $ISO/systools/mkdebian.sh && grep -q 'install -m 755 "$HERE/sys/root/usr/lib/rudolf/debian-cnf" $R/usr/lib/command-not-found' $ISO/systools/mkdebian.sh && ! grep -q "cat > \$R/usr/local/bin/sudo" $ISO/systools/mkdebian.sh && echo 1)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
