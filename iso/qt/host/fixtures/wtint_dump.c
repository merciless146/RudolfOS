/* 1.6.3 Part 36: iso/sys/ui/wtint.h's numbers, printed for iso/qt/host/wtint163_t.sh to compare with the page's themeTint */
#include <stdio.h>
#include "../../../sys/ui/wtint.h"
int main(void)
{
	const char *const A[] = { "#dc2626", "#ea580c", "#d97706", "#ca8a04", "#65a30d", "#16a34a", "#0d9488", "#0891b2",
		"#0284c7", "#2563eb", "#4f46e5", "#9333ea", "#c026d3", "#db2777", "#92400e", "#475569",
		"#ffff00", "#ffffff", "#000000", "#808080", "#7f1d1d" };
	for (unsigned i = 0; i < sizeof A / sizeof *A; i++) for (int d = 0; d < 2; d++) {
		WTTint t = wt_tint(A[i], d); char b[8], y[8], p[8], r[8], tb[8]; WTLch l = wt_oklch(A[i]);
		wt_hex(t.base, b); wt_hex(t.body, y); wt_hex(t.panel, p); wt_hex(t.border, r); wt_hex(t.tb, tb);
		printf("%s %d %s %s %s %s %s %.4f %.4f %.4f %.4f %.4f %.4f %.4f\n", A[i], d, b, y, p, r, tb,
			wt_contrast(t.base, t.fg), wt_contrast(t.body, t.fg), wt_contrast(t.panel, t.tbfg), wt_contrast(t.border, t.tbfg), wt_contrast(t.tb, t.tbfg), l.H, l.C);
	}
	return 0;
}
