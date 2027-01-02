#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 12, items 1 and 8): Dasher's mail helper, iso/sys/rudolf-mail.c, against stand-in servers with TLS: what it should do,
# every way a server misbehaves, a message sent once, its confinement (mail165_t.py); then a real Dovecot where there is one; with MAIL_MUT=1 each
# protection taken out in turn. All names and addresses are made up; nothing leaves this computer. Needs root (it gives the helper its own user),
# gcc, python3, openssl and libssl-dev; ports 8660 to 8669 (MAIL_PORT=N: others).   sh mail165_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in gcc python3 openssl setpriv; do command -v $t >/dev/null || { echo "FAIL needs $t"; exit 1; }; done
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/mail165.XXXXXX); chmod 0711 $T; trap 'rm -rf $T' EXIT
. $HERE/../../systools/hardflags.sh; export HARD
unset HTTPS_PROXY HTTP_PROXY https_proxy http_proxy ALL_PROXY NO_PROXY no_proxy
cd $T || exit 1
openssl req -x509 -newkey rsa:2048 -nodes -keyout ca.key -out ca.crt -days 2 -subj "/CN=Rudolf test authority" -addext keyUsage=critical,keyCertSign,cRLSign 2>/dev/null || { echo "FAIL openssl"; exit 1; }
# leaf NAME HOST [more of x509]: a certificate of the test's authority
leaf() { n=$1; h=$2; shift 2; openssl req -newkey rsa:2048 -nodes -keyout $n.key -out $n.csr -subj "/CN=$h" 2>/dev/null && printf 'subjectAltName=DNS:%s\n' "$h" > $n.ext && openssl x509 -req -in $n.csr -CA ca.crt -CAkey ca.key -CAcreateserial -out $n.crt -extfile $n.ext "$@" 2>/dev/null || { echo "FAIL openssl ($n)"; exit 1; }; }
leaf srv localhost -days 2; leaf other mail.example.com -days 2
# (an end that is past, without a faketime: a start and an end given to openssl ca)
mkdir ca; : > ca/index; echo 01 > ca/serial; printf '[ca]\ndefault_ca=c\n[c]\ndir=ca\ndatabase=ca/index\nserial=ca/serial\nnew_certs_dir=ca\ndefault_md=sha256\npolicy=p\n[p]\ncommonName=supplied\n' > ca.cnf
openssl req -newkey rsa:2048 -nodes -keyout old.key -out old.csr -subj "/CN=localhost" 2>/dev/null; printf 'subjectAltName=DNS:localhost\n' > old.ext
openssl ca -batch -config ca.cnf -in old.csr -out old.crt -cert ca.crt -keyfile ca.key -startdate 20200101000000Z -enddate 20210101000000Z -extfile old.ext -notext 2>/dev/null; [ -s old.crt ] || { echo "FAIL openssl (old)"; exit 1; }
openssl req -x509 -newkey rsa:2048 -nodes -keyout self.key -out self.crt -days 2 -subj "/CN=localhost" -addext 'subjectAltName=DNS:localhost' 2>/dev/null; chmod 644 ca.crt
r=0
if [ -n "$MAIL_MUT" ]; then python3 $HERE/mail165_t.py $T mut || r=1
else
	python3 $HERE/mail165_t.py $T || r=1
	if command -v dovecot >/dev/null; then python3 $HERE/mail165_t.py $T real || r=1; elif [ -n "$MAIL_REAL" ]; then echo "FAIL no Dovecot here"; r=1; else echo "SKIP a real server: no Dovecot here (apt-get install dovecot-imapd)"; fi
fi
exit $r
