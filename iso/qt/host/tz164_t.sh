#!/bin/sh
# 1.6.4 (the owner's ThinkPad, 2026-12-19: YouTube stopped every video after about a minute, "ump.spsrejectfailure": its servers
# refused the bot check of a Chromium that ran on UTC, because Rudolf OS never set the system's time zone; a Chromium told
# America/Chicago played on). The clock's time zone (Settings: S.tz) is now the system's:
#   - the power helper's "power timezone ZONE" (rudolf-power.c, built with -DRR_TEST): /etc/localtime a link to the zone's file,
#     /etc/timezone its name, /persist/etc/rudolf-timezone on an installed system; every name not in the zone list refused, and
#     nothing changed then;
#   - rudolfd's tz_follow (rudolfd-desktop.inc), run with stand-ins for the storage copy and the helper: the account signed in
#     last's zone, asked for only when it changed, nothing for an account without one;
#   - rudolf-init puts the saved zone back through the same helper at the start.
# No root needed; gcc.   sh tz164_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; P=0; F=0
ok() { if [ "$2" = 0 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
mkdir -p $W/etc $W/persist $W/run $W/zi/America $W/zi/Etc $W/zi/posix $W/bin $W/outside
tzf() { printf 'TZif2\000\000\000' > "$1"; }   # (a zone file's first bytes)
tzf $W/zi/America/Chicago; tzf $W/zi/America/New_York; tzf $W/zi/Etc/UTC; tzf $W/zi/posix/UTC; tzf $W/outside/Evil
echo 'not a zone' > $W/zi/America/Notazone; ln -s $W/outside/Evil $W/zi/America/Link; mkdir -p $W/zi/.hid; tzf $W/zi/.hid/Z
gcc -O2 -w -DRR_TEST -DRR_TEST_CONF="\"$W/rr.conf\"" -I$SYS -o $W/power $SYS/rudolf-power.c 2>$W/cc
ok '1. the power helper builds for the test' $([ -x $W/power ]; echo $?) "$(head -c 300 $W/cc)"
pw() { RR_TEST_RUN=$W/run RR_TEST_ETC=$W/etc RR_TEST_PERSIST=$W/persist RR_TEST_ZONEINFO=$W/zi RR_TEST_HEALTH=$W/health.log RR_TEST_BIN=$W/bin $W/power timezone "$@" </dev/null 2>/dev/null; }
touch $W/run/persistent
o=$(pw America/Chicago); r=$?
ok '2. power timezone America/Chicago: /etc/localtime a link to the zone file (as ICU and the C library read it), /etc/timezone its name' \
  $([ $r = 0 ] && [ "$(readlink $W/etc/localtime)" = "$W/zi/America/Chicago" ] && [ "$(cat $W/etc/timezone)" = America/Chicago ] && [ "$o" = set ]; echo $?) "status $r, out $o, link $(readlink $W/etc/localtime)"
ok '3. ...and kept for the next start on an installed system (/persist/etc/rudolf-timezone)' $([ "$(cat $W/persist/etc/rudolf-timezone 2>/dev/null)" = America/Chicago ]; echo $?)
o=$(pw America/Chicago); ok '4. the same zone again: "unchanged", the link as it was' $([ "$o" = unchanged ] && [ "$(readlink $W/etc/localtime)" = "$W/zi/America/Chicago" ]; echo $?) "$o"
pw America/New_York >/dev/null; ok '5. another zone: the link follows' $([ "$(readlink $W/etc/localtime)" = "$W/zi/America/New_York" ] && [ "$(cat $W/persist/etc/rudolf-timezone)" = America/New_York ]; echo $?)
b=0; for z in '../outside/Evil' '/etc/passwd' 'America/../../outside/Evil' 'America//Chicago' '.hid/Z' 'America/.Chicago' 'posix/UTC' \
	'America/Link' 'America/Notazone' 'America/Nowhere' 'America' 'America/Chicago ' 'Amer ica/Chicago' 'America/Chicago;rm' "$(printf 'A%.0s' $(seq 70))" '' '-x' 'America/-x'; do
	pw "$z" >/dev/null; [ $? = 2 ] || { b=1; echo "  (not refused: [$z])"; }; done
ok '6. names not in the zone list refused (a way out of it, a link out, not a zone file, odd characters, too long, empty): status 2' $b
ok '...and nothing changed by them' $([ "$(readlink $W/etc/localtime)" = "$W/zi/America/New_York" ] && [ "$(cat $W/etc/timezone)" = America/New_York ]; echo $?)
ok '...each refusal said in the health log' $(grep -q 'time zone that is not in the zone list' $W/health.log; echo $?)
o=$(RR_TEST_RUN=$W/run RR_TEST_ETC=$W/etc RR_TEST_PERSIST=$W/persist RR_TEST_ZONEINFO=$W/zi RR_TEST_HEALTH=$W/health.log $W/power timezone A B </dev/null 2>/dev/null); ok '7. two zones at once: refused' $([ $? = 2 ]; echo $?)
rm -f $W/run/persistent $W/persist/etc/rudolf-timezone; pw Etc/UTC >/dev/null
ok '8. running live (not installed): /etc only, nothing in /persist' $([ "$(readlink $W/etc/localtime)" = "$W/zi/Etc/UTC" ] && [ ! -e $W/persist/etc/rudolf-timezone ]; echo $?)
# ---- rudolfd's tz_follow, with stand-ins for the storage copy (its accounts, each one's settings) and the helper
{ cat <<'C'
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef struct { char *file, *data; } dls;
static const char *LAST = "", *SETS[8][2]; static int NSET, CALLS, HELPER = 1, ST;
static char ASKED[128];
static void dls_open(dls *l) { l->file = strdup("x"); l->data = l->file; }
static void dls_close(dls *l) { free(l->file); }
static void dlast_acct(dls *l, char *o, size_t n) { (void)l; snprintf(o, n, "%s", LAST); }
static char *dls_get(dls *l, const char *k) { (void)l; for (int i = 0; i < NSET; i++) if (!strcmp(SETS[i][0], k)) return strdup(SETS[i][1]); return NULL; }
static const char *dj_get(const char *o, const char *k) { char p[64]; snprintf(p, sizeof p, "\"%s\":", k); const char *s = strstr(o, p); return s ? s + strlen(p) : NULL; }
static char *dj_str(const char *v) { if (!v || *v != '"') return NULL; const char *e = strchr(v + 1, '"'); return e ? strndup(v + 1, e - v - 1) : NULL; }
static int root_have(const char *h) { (void)h; return HELPER; }
static char WROTE[80]; static int WIN; static int boot_windows(void) { return WIN; }   /* (1.6.5) */
static int root_power(const char *const a[], char *o, size_t n) { if (!strcmp(a[1], "clock-write")) { snprintf(WROTE, sizeof WROTE, "%s", a[2] ? a[2] : "-"); return 0; } if (o && n) snprintf(o, n, "%s", ST ? "" : "set"); CALLS++; snprintf(ASKED, sizeof ASKED, "%s %s", a[1], a[2]); return ST; }
C
  awk '/^static char tz_applied\[72\];$/{p=1} p{print} p&&/^}$/{exit}' $SYS/rudolfd-desktop.inc
  cat <<'C'
int main(void)
{
	SETS[0][0] = "bd95set:ann"; SETS[0][1] = "{\"h24\":true,\"tz\":\"America/Chicago\"}";
	SETS[1][0] = "bd95set:bob"; SETS[1][1] = "{\"h24\":false}";
	SETS[2][0] = "bd95set"; SETS[2][1] = "{\"tz\":\"Europe/Berlin\"}"; NSET = 3;
	LAST = "ann"; tz_follow(); printf("a %d %s\n", CALLS, ASKED);
	tz_follow(); printf("b %d\n", CALLS);
	SETS[0][1] = "{\"tz\":\"America/New_York\"}"; tz_follow(); printf("c %d %s\n", CALLS, ASKED);
	LAST = "bob"; int c0 = CALLS; tz_follow(); printf("d %d\n", CALLS - c0);
	LAST = ""; tz_applied[0] = 0; c0 = CALLS; tz_follow(); printf("e %d %s\n", CALLS - c0, ASKED);
	tz_applied[0] = 0; ST = 2; c0 = CALLS; tz_follow(); tz_follow(); printf("f %d\n", CALLS - c0);
	tz_applied[0] = 0; ST = 0; WROTE[0] = 0; tz_follow(); printf("h %s", WROTE); tz_applied[0] = 0; WIN = 1; tz_follow(); printf(" %s\n", WROTE);   /* (1.6.5: and the hardware clock after it) */
	tz_applied[0] = 0; HELPER = 0; c0 = CALLS; tz_follow(); printf("g %d\n", CALLS - c0);
	return 0;
}
C
} > $W/tf.c
gcc -w -o $W/tf $W/tf.c 2>$W/cc2
ok '9. rudolfd'"'"'s tz_follow builds with its stand-ins' $([ -x $W/tf ]; echo $?) "$(head -c 300 $W/cc2)"
o=$($W/tf 2>/dev/null)
ok '10. the account signed in last'"'"'s zone asked of the power helper (power timezone America/Chicago)' $(echo "$o" | grep -qx 'a 1 timezone America/Chicago'; echo $?) "$o"
ok '11. ...not asked again at the next save while it is the same' $(echo "$o" | grep -qx 'b 1'; echo $?)
ok '12. ...asked again when the account changes it' $(echo "$o" | grep -qx 'c 2 timezone America/New_York'; echo $?)
ok '13. an account without a zone of its own changes nothing (the system keeps the last one)' $(echo "$o" | grep -qx 'd 0'; echo $?)
ok '14. nobody signed in yet: the last settings'"'"' zone (bd95set)' $(echo "$o" | grep -qx 'e 1 timezone Europe/Berlin'; echo $?)
ok '15. a zone the helper refused is not asked for again at every save' $(echo "$o" | grep -qx 'f 1'; echo $?)
ok '16. no power helper: nothing asked' $(echo "$o" | grep -qx 'g 0'; echo $?)
ok '16b. (1.6.5) the hardware clock written after it, as Windows reads it where there is one' $(echo "$o" | grep -qx 'h - windows'; echo $?) "$o"
ok '17. rudolfd follows it after each save of the storage copy (both ways of saving) and at its start' \
  $([ "$(grep -c 'tz_follow();' $SYS/rudolfd.c)" -ge 2 ] && grep -q 'au_sync(); tz_follow();' $SYS/rudolfd-desktop.inc; echo $?)
# ---- rudolf-init: the saved zone put back at the start, through the helper
L=$(grep -n 'persist/etc/rudolf-timezone' $SYS/root/sbin/rudolf-init | grep 'root/power timezone' | head -1 | cut -d: -f2-)
ok '18. rudolf-init has the line' $([ -n "$L" ]; echo $?)
cat > $W/bin/helperstub <<EOF
#!/bin/sh
echo "\$@" > $W/init-asked
EOF
chmod +x $W/bin/helperstub; mkdir -p $W/persist2/etc; echo 'America/Chicago' > $W/persist2/etc/rudolf-timezone
L2=$(printf '%s' "$L" | sed -e "s#/persist/etc/#$W/persist2/etc/#g" -e "s#/usr/lib/rudolf/root/power#$W/bin/helperstub#g")
sh -c "$L2"; ok '19. ...which asks the power helper for the saved zone at the start' $([ "$(cat $W/init-asked 2>/dev/null)" = 'timezone America/Chicago' ]; echo $?) "$(cat $W/init-asked 2>/dev/null)"
rm -f $W/init-asked $W/persist2/etc/rudolf-timezone; sh -c "$L2"; ok '...and nothing without a saved zone' $([ ! -e $W/init-asked ]; echo $?)
echo "$P passed, $F failed"; [ $F = 0 ]
