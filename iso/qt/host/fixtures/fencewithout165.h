/* dispuser165_t.sh: rudolf-display's fence with one entry left out, the one /run/without names (a rule's number; 100 and a system
 * call's), or without its second or third wall. Included before the source. */
#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
static int fence_test_without(void) { FILE *f = fopen("/run/without", "r"); int n = -1; if (f) { if (fscanf(f, "%d", &n) != 1) n = -1; fclose(f); } return n; }
#define FENCE_WITHOUT fence_without
static int fence_without = -1;
__attribute__((constructor)) static void fence_test_start(void) { fence_without = fence_test_without(); }
