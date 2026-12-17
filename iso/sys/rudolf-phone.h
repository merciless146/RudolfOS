/*
 * rudolf-phone.h - 1.6.4 (docs/plan-1.6.4.md Part 20, item 6): which USB devices are phones and cameras whose files can be
 * opened. The same code in rudolfd (rudolfd-phone.inc: the list for File Explorer) and in the drives helper
 * (rudolf-drives-phone.inc, which opens one), so the rule cannot drift between the two.
 *
 * Read from the kernel's own records only (/sys/bus/usb/devices): the device itself is never asked anything here.
 *   MTP   a phone in "File transfer", a media player: an interface that calls itself MTP, or (players older than that habit)
 *         a device of libmtp's own list (/usr/share/rudolf/mtp-usb-ids, VVVV:PPPP a line) with a vendor or picture interface
 *   PTP   a camera, an iPhone, a phone in "Photo transfer": the USB class for pictures (06/01/01)
 * A device that waits to be let in (plugged in while the screen was locked: Part 13) has no interfaces yet, so it is neither.
 *
 * A device is named BBB-DDD, its USB bus and number (its node is /dev/bus/usb/BBB/DDD): a number is not used again until the
 * bus has gone round, so a phone taken out and put back is another one.
 *
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#ifndef RUDOLF_PHONE_H
#define RUDOLF_PHONE_H
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <ctype.h>
#include <dirent.h>
#include <limits.h>
#define PH_FN static __attribute__((unused))
#ifndef PH_IDS
#define PH_IDS "/usr/share/rudolf/mtp-usb-ids"
#endif
#define PH_MTP 1
#define PH_PTP 2
#define PH_MAX 16
struct ph_dev { char dev[8], sys[40], id[12], name[100]; int kind; };

/* BBB-DDD, three digits each, neither 000 */
PH_FN int ph_dev_ok(const char *d)
{
	if (!d || strlen(d) != 7 || d[3] != '-') return 0;
	for (int i = 0; i < 7; i++) if (i != 3 && !(d[i] >= '0' && d[i] <= '9')) return 0;
	return atoi(d) > 0 && atoi(d + 4) > 0;
}
PH_FN void ph_line(const char *dir, const char *f, char *o, size_t n)
{
	char p[PATH_MAX]; o[0] = 0; if (snprintf(p, sizeof p, "%s/%s", dir, f) >= (int)sizeof p) return;
	FILE *h = fopen(p, "re"); if (!h) return;
	if (!fgets(o, (int)n, h)) o[0] = 0;
	fclose(h); o[strcspn(o, "\r\n")] = 0;
}
/* a name the device gives itself: printable, no quote or backslash, one space at a time, valid UTF-8 left as it is */
PH_FN void ph_clean(const char *s, char *o, size_t n)
{
	size_t k = 0;
	for (const unsigned char *c = (const unsigned char *)s; *c && k + 5 < n; ) {
		int l = *c < 0x80 ? 1 : (*c & 0xe0) == 0xc0 && *c >= 0xc2 ? 2 : (*c & 0xf0) == 0xe0 ? 3 : (*c & 0xf8) == 0xf0 && *c <= 0xf4 ? 4 : 0, ok = l > 0;
		for (int i = 1; i < l; i++) if ((c[i] & 0xc0) != 0x80) { ok = 0; break; }
		if (!ok) { c++; continue; }
		if (l == 1 && (*c < 0x20 || *c == 0x7f || *c == '"' || *c == '\\')) { c++; continue; }
		if (*c == ' ' && (!k || o[k - 1] == ' ')) { c++; continue; }
		memcpy(o + k, c, (size_t)l); k += (size_t)l; c += l;
	}
	while (k && o[k - 1] == ' ') k--;
	o[k] = 0;
}
PH_FN int ph_known(const char *ids, const char *id)
{
	FILE *f = fopen(ids, "re"); if (!f) return 0;
	char l[32]; int hit = 0;
	while (!hit && fgets(l, sizeof l, f)) { l[strcspn(l, "\r\n")] = 0; hit = !strcasecmp(l, id); }
	fclose(f); return hit;
}
/* the phones and cameras plugged in, into v (at most max); how many. usb: /sys/bus/usb/devices */
PH_FN int ph_scan(const char *usb, const char *ids, struct ph_dev *v, int max)
{
	DIR *d = opendir(usb); struct dirent *e; int n = 0;
	while (d && n < max && (e = readdir(d))) {
		if (!isdigit((unsigned char)e->d_name[0]) || strchr(e->d_name, ':') || strlen(e->d_name) >= sizeof v[0].sys) continue;   /* (not a root hub, not an interface) */
		char s[PATH_MAX], vid[16], pid[16], a[16], b[160], c[160]; if (snprintf(s, sizeof s, "%s/%s", usb, e->d_name) >= (int)sizeof s) continue;
		ph_line(s, "authorized", a, sizeof a); if (!strcmp(a, "0")) continue;
		ph_line(s, "idVendor", vid, sizeof vid); ph_line(s, "idProduct", pid, sizeof pid);
		if (strlen(vid) != 4 || strlen(pid) != 4 || strspn(vid, "0123456789abcdefABCDEF") != 4 || strspn(pid, "0123456789abcdefABCDEF") != 4) continue;
		ph_line(s, "busnum", a, sizeof a); int bus = atoi(a); ph_line(s, "devnum", a, sizeof a); int num = atoi(a);
		if (bus < 1 || bus > 999 || num < 1 || num > 999) continue;
		struct ph_dev x; memset(&x, 0, sizeof x); snprintf(x.dev, sizeof x.dev, "%03d-%03d", bus, num);
		memcpy(x.sys, e->d_name, strlen(e->d_name) + 1); snprintf(x.id, sizeof x.id, "%.4s:%.4s", vid, pid);
		int mtp = 0, ptp = 0, own = 0; DIR *i = opendir(s); struct dirent *f; size_t L = strlen(e->d_name);
		while (i && (f = readdir(i))) {
			if (strncmp(f->d_name, e->d_name, L) || f->d_name[L] != ':') continue;
			char q[PATH_MAX], cl[8], sc[8], pr[8]; if (snprintf(q, sizeof q, "%s/%s", s, f->d_name) >= (int)sizeof q) continue;
			ph_line(q, "bInterfaceClass", cl, sizeof cl); ph_line(q, "bInterfaceSubClass", sc, sizeof sc); ph_line(q, "bInterfaceProtocol", pr, sizeof pr);
			ph_line(q, "interface", b, sizeof b);
			int pic = !strcmp(cl, "06"), ven = !strcasecmp(cl, "ff") && strcmp(sc, "42");   /* (ff/42: a phone's USB debugging) */
			if ((pic || ven) && (strstr(b, "MTP") || strstr(b, "mtp"))) mtp = 1;
			else if (pic && !strcmp(sc, "01")) ptp = 1;
			if (pic || ven) own = 1;
		}
		if (i) closedir(i);
		if (!mtp && own && ph_known(ids, x.id)) mtp = 1;
		if (!mtp && !ptp) continue;
		x.kind = mtp ? PH_MTP : PH_PTP;
		char m[160], t[340]; ph_line(s, "manufacturer", m, sizeof m); ph_line(s, "product", c, sizeof c);
		if (*m && !strncasecmp(c, m, strlen(m))) m[0] = 0;   /* ("Canon" "Canon EOS R6") */
		snprintf(t, sizeof t, "%s %s", m, c); ph_clean(t, x.name, sizeof x.name);
		if (!*x.name) snprintf(x.name, sizeof x.name, "%s", mtp ? "Phone" : "Camera");
		v[n++] = x;
	}
	if (d) closedir(d);
	return n;
}
PH_FN int ph_find(const char *usb, const char *ids, const char *dev, struct ph_dev *o)
{
	struct ph_dev v[PH_MAX]; int n = ph_scan(usb, ids, v, PH_MAX);
	for (int i = 0; i < n; i++) if (!strcmp(v[i].dev, dev)) { *o = v[i]; return 1; }
	return 0;
}
/* the folder under /media a phone's files are in: "phone-" and its name with letters, digits and - only (devplug's drives are
   named in lower-case letters and digits alone, so never one of these) */
PH_FN void ph_folder(const char *name, char *o, size_t n)
{
	size_t k = (size_t)snprintf(o, n, "phone-"), z = k;
	for (const char *c = name; *c && k + 1 < n && k < 46; c++) {
		if (isalnum((unsigned char)*c)) o[k++] = *c; else if (k > z && o[k - 1] != '-') o[k++] = '-';
	}
	while (k > z && o[k - 1] == '-') k--;
	o[k] = 0; if (k == z) snprintf(o, n, "phone-1");
}
#endif
