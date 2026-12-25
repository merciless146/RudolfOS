/* 1.6.5 (pwlen165_t.sh): rudolf-pwlen.h's answers for the test's list: a line of JSON-free text each: hex of the password, a tab, the
   account's name; answered "CHARS HINT" a line. */
#include <stdio.h>
#include <stdlib.h>
#define PW_HINT
#include "../../../sys/rudolf-pwlen.h"
int main(void)
{
	static char l[8192];
	while (fgets(l, sizeof l, stdin)) {
		l[strcspn(l, "\n")] = 0; char *n = strchr(l, '\t'); if (n) *n++ = 0;
		char *p = l, *o = l; for (; p[0] && p[1]; p += 2) { char h[3] = { p[0], p[1], 0 }; *o++ = (char)strtol(h, NULL, 16); } *o = 0;
		printf("%d %d %s\n", pw_chars(l), pw_hint(l, n), pw_hint_say(pw_hint(l, n)));
	}
	return 0;
}
