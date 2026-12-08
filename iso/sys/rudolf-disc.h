/*
 * rudolf-disc.h - a DVD or CD drive's disc, read through a descriptor rudolfd was handed (Rudolf OS 1.6.4,
 * docs/plan-1.6.4.md Part 18, item 1). Included by rudolfd (rudolfd-discs.inc) and by the QEMU check's fixture
 * (iso/qt/host/fixtures/discopen.c); it opens nothing itself: the descriptor comes from the drives helper's disc-open,
 * the one way an account's request reaches a disc drive (root's and the cdrom group's, which no account is in).
 *
 *   disc_toc(fd, &toc)   the disc's table of contents: its tracks (audio or data), where each starts and how long it is
 *                        (in CD frames, 75 a second), and the lead-out. 0, or -1 with toc.why saying why (no disc, the tray
 *                        open, a drive that gives no table)
 *
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#ifndef RUDOLF_DISC_H
#define RUDOLF_DISC_H
#include <errno.h>
#include <string.h>
#include <sys/ioctl.h>
#include <linux/cdrom.h>

#define DISC_MAXTRACKS 99
struct disc_track { int n, audio; long start, frames; };
struct disc_toc { int first, last, count; long leadout; struct disc_track t[DISC_MAXTRACKS]; const char *why; };

static __attribute__((unused)) int disc_toc(int fd, struct disc_toc *toc)
{
	memset(toc, 0, sizeof *toc);
	int st = ioctl(fd, CDROM_DRIVE_STATUS, CDSL_CURRENT);
	if (st == CDS_TRAY_OPEN) { toc->why = "the drive's tray is open"; return -1; }
	if (st == CDS_NO_DISC) { toc->why = "there is no disc in the drive"; return -1; }
	if (st == CDS_DRIVE_NOT_READY) { toc->why = "the drive is not ready yet (the disc is spinning up)"; return -1; }
	/* (CDS_NO_INFO: a drive that cannot say; its table is asked for anyway) */
	if (st >= 0 && st != CDS_DISC_OK && st != CDS_NO_INFO) { toc->why = "the drive has no disc it can read"; return -1; }
	struct cdrom_tochdr h;
	if (ioctl(fd, CDROMREADTOCHDR, &h)) { toc->why = errno == ENOMEDIUM ? "there is no disc in the drive" : "the disc's table of contents could not be read"; return -1; }
	if (h.cdth_trk0 < 1 || h.cdth_trk1 < h.cdth_trk0 || h.cdth_trk1 > DISC_MAXTRACKS) { toc->why = "the disc's table of contents is not one"; return -1; }
	toc->first = h.cdth_trk0; toc->last = h.cdth_trk1;
	for (int i = toc->first; i <= toc->last + 1; i++) {
		struct cdrom_tocentry e; memset(&e, 0, sizeof e);
		e.cdte_track = i > toc->last ? CDROM_LEADOUT : (unsigned char)i; e.cdte_format = CDROM_LBA;
		if (ioctl(fd, CDROMREADTOCENTRY, &e)) { toc->why = "a track of the disc's table of contents could not be read"; return -1; }
		if (i > toc->last) { toc->leadout = e.cdte_addr.lba; break; }
		struct disc_track *t = &toc->t[toc->count++];
		t->n = i; t->audio = !(e.cdte_ctrl & CDROM_DATA_TRACK); t->start = e.cdte_addr.lba;
	}
	for (int i = 0; i < toc->count; i++) {
		long end = i + 1 < toc->count ? toc->t[i + 1].start : toc->leadout;
		toc->t[i].frames = end > toc->t[i].start ? end - toc->t[i].start : 0;
	}
	return 0;
}
#endif
