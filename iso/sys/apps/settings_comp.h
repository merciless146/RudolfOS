/*
 * settings_comp.h - rudolf-settings: the row "Use the desktop's compositor" (settings_comp.c; 1.6.5, docs/plan-1.6.5.md Part 11, item 4).
 * compswitch.h's COMP_CORE decides whether it is there: 0, nothing of it is in Settings, the same program as without it. GPL-2.0-or-later.
 */
#ifndef SETTINGS_COMP_H
#define SETTINGS_COMP_H
#include "../compswitch.h"
#if COMP_CORE
void comp_row(void);              /* the row, under Display Properties' Screen */
void comp_row_reset(void);        /* Reset to defaults: the setting not chosen again */
const char *comp_row_find(void);  /* for Search in Settings before the page was opened: the row's name; NULL: not shown */
#else
#define comp_row() ((void)0)
#define comp_row_reset() ((void)0)
#define comp_row_find() NULL
#endif
#endif
