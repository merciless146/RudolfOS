#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 9, item 1): how a new password is measured, on the page (desktop/pwlen65.js) and in rudolfd, Debian's
# setup and the native Settings (iso/sys/rudolf-pwlen.h): the same list through both (fixtures/pwlen.js), then rudolf-debian's own
# refusal. rudolfd's half with the accounts: fresh164_t.sh 73 and on.   sh pwlen165_t.sh   (gcc, node)
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/pwlen165.XXXXXX); trap 'rm -rf $T' EXIT
gcc -O1 -g -fsanitize=address,undefined -fno-sanitize-recover=all -Wall -Wextra -Werror -o $T/pwlen $HERE/fixtures/pwlen.c 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
node $HERE/fixtures/pwlen.js $T/pwlen
