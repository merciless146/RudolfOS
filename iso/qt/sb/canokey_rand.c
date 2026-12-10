/* Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 7, the CanoKey check in QEMU): tests only. Appended to canokey-qemu's
   Src/qemu.c when fido-check.yml builds it. canokey-crypto's random32() is a weak, fixed-seed generator (seed 0), so
   every new CanoKey state file gets the same key-handle key and secrets: two "different" keys are clones, and one
   answers for the other's credentials (rudolfd refused such an answer by its counter: "it may have been copied"). This
   strong random32() takes the host's randomness instead, so each new key is a key of its own. */
#include <stdint.h>
#include <stdlib.h>
#include <sys/random.h>
uint32_t random32(void)
{
	uint32_t r;
	if (getrandom(&r, sizeof r, 0) != (ssize_t)sizeof r) abort();
	return r;
}
