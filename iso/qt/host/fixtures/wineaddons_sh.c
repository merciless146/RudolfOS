/* 1.6.3 Part 23: prints rudolf-debian's Wine Gecko script (rudolf-wineaddons.h), for winwhite163_t.sh to run as Debian's root */
#include <stdio.h>
#include "rudolf-wineaddons.h"
int main(void) { fputs(WINE_ADDONS_SH, stdout); return 0; }
