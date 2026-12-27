/* 1.6.5 Part 11 (docs/compositor-1.6.5.md): the ways a compositor could be built into rudolf-native, measured against each other. A bench,
 * not the compositor: libxcb on a connection of its own, the order of windows kept from X's events, what changed taken once a frame.
 *   compways [--painter raw|cairo] [--occl 0|1] [--same-loop] [--stall MS --every MS] [--fs none|naive|safe] [--secs N] [--xpid PID]
 * --same-loop: painting happens on the loop that is also held up (--stall every --every ms), as if on the shell's own thread; otherwise on a
 * thread of its own. --fs: a full-screen window left unredirected, switched in the first order that comes to mind (naive) or in the order that
 * never shows anything else (safe). Lines on stdin: "lock ID,ID..", "unlock", "wedge" (the painting stops answering), "quit".
 * GPL-2.0-or-later. */
#define _GNU_SOURCE
#include <xcb/xcb.h>
#include <xcb/composite.h>
#include <xcb/damage.h>
#include <xcb/present.h>
#include <xcb/render.h>
#include <xcb/shape.h>
#include <xcb/xfixes.h>
#include <xcb/xcb_renderutil.h>
#include <cairo/cairo-xcb.h>
#include <poll.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <sys/eventfd.h>
#include <sys/resource.h>
#include <sys/socket.h>
typedef struct Win { xcb_window_t id; int x, y, w, h, bw, map, argb, io, unred, hurt, shaped; xcb_visualid_t vis; xcb_render_pictformat_t fmt; xcb_damage_damage_t dmg; xcb_pixmap_t pix; xcb_render_picture_t pic; cairo_surface_t *cs; cairo_region_t *shape; struct Win *up, *down; } Win;
static xcb_connection_t *C; static xcb_screen_t *SC; static xcb_window_t ROOT, OVL; static int SW, SH, cairo_p, occl = 1, same, fsm = 2; static double stall, every = 1000, secs = 8;
static Win *bot, *top; static const xcb_render_query_pict_formats_reply_t *PF; static xcb_pixmap_t BACK; static xcb_render_picture_t BP; static cairo_surface_t *BCS; static cairo_region_t *DIRTY; static uint8_t dev, pop;
static int pend, npaint, nevt; static uint32_t serial; static double paint_ms[200000], gap_max, last_done; static xcb_window_t unred; static cairo_region_t *HOLE;
static atomic_int locked, wedge, quit; static xcb_window_t ok_ids[16]; static int nok; static pthread_mutex_t MX = PTHREAD_MUTEX_INITIALIZER; static int EFD;
static double now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e3 + t.tv_nsec / 1e6; }
static Win *find(xcb_window_t w) { for (Win *p = bot; p; p = p->up) if (p->id == w) return p; return NULL; }
static cairo_region_t *wreg(Win *p) { cairo_rectangle_int_t r = { p->x, p->y, p->w + 2 * p->bw, p->h + 2 * p->bw }; cairo_region_t *g = cairo_region_create_rectangle(&r); if (p->shaped && p->shape) { cairo_region_t *s = cairo_region_copy(p->shape); cairo_region_translate(s, p->x + p->bw, p->y + p->bw); cairo_region_intersect(g, s); cairo_region_destroy(s); } return g; }
static void dirt(Win *p) { cairo_region_t *g = wreg(p); cairo_region_union(DIRTY, g); cairo_region_destroy(g); }
static void rel(Win *p) { if (p->cs) { cairo_surface_finish(p->cs); cairo_surface_destroy(p->cs); p->cs = NULL; } if (p->pic) xcb_render_free_picture(C, p->pic); if (p->pix) xcb_free_pixmap(C, p->pix); p->pic = 0; p->pix = 0; }
static xcb_visualtype_t *vt(xcb_visualid_t v) { for (xcb_depth_iterator_t d = xcb_screen_allowed_depths_iterator(SC); d.rem; xcb_depth_next(&d)) for (xcb_visualtype_iterator_t i = xcb_depth_visuals_iterator(d.data); i.rem; xcb_visualtype_next(&i)) if (i.data->visual_id == v) return i.data; return NULL; }
static void bindw(Win *p)
{
	if (p->pic || !p->map || p->unred || !p->io) return; p->pix = xcb_generate_id(C); xcb_composite_name_window_pixmap(C, p->id, p->pix); p->pic = xcb_generate_id(C);
	uint32_t v = XCB_SUBWINDOW_MODE_INCLUDE_INFERIORS; xcb_render_create_picture(C, p->pic, p->pix, p->fmt, XCB_RENDER_CP_SUBWINDOW_MODE, &v);
	if (cairo_p) p->cs = cairo_xcb_surface_create(C, p->pix, vt(p->vis), p->w + 2 * p->bw, p->h + 2 * p->bw);
}
static void unlink_(Win *p) { if (p->down) p->down->up = p->up; else bot = p->up; if (p->up) p->up->down = p->down; else top = p->down; p->up = p->down = NULL; }
static void put_above(Win *p, xcb_window_t sib) { Win *s = sib ? find(sib) : NULL; if (sib && !s) s = top; if (!s) { p->up = bot; p->down = NULL; if (bot) bot->down = p; else top = p; bot = p; } else { p->down = s; p->up = s->up; if (s->up) s->up->down = p; else top = p; s->up = p; } }
static void shape_get(Win *p)
{
	xcb_shape_query_extents_reply_t *e = xcb_shape_query_extents_reply(C, xcb_shape_query_extents(C, p->id), NULL); p->shaped = e && e->bounding_shaped; free(e);
	if (p->shape) cairo_region_destroy(p->shape); p->shape = NULL; if (!p->shaped) return;
	xcb_shape_get_rectangles_reply_t *r = xcb_shape_get_rectangles_reply(C, xcb_shape_get_rectangles(C, p->id, XCB_SHAPE_SK_BOUNDING), NULL); if (!r) return; p->shape = cairo_region_create();
	xcb_rectangle_t *q = xcb_shape_get_rectangles_rectangles(r); for (int i = 0; i < xcb_shape_get_rectangles_rectangles_length(r); i++) { cairo_rectangle_int_t c = { q[i].x, q[i].y, q[i].width, q[i].height }; cairo_region_union_rectangle(p->shape, &c); } free(r);
}
static void add(xcb_window_t w, xcb_window_t sib)
{
	if (w == OVL || find(w)) return; xcb_get_window_attributes_cookie_t ac = xcb_get_window_attributes(C, w); xcb_get_geometry_cookie_t gc = xcb_get_geometry(C, w);
	xcb_get_window_attributes_reply_t *a = xcb_get_window_attributes_reply(C, ac, NULL); xcb_get_geometry_reply_t *g = xcb_get_geometry_reply(C, gc, NULL); if (!a || !g) { free(a); free(g); return; }
	Win *p = calloc(1, sizeof *p); p->id = w; p->x = g->x; p->y = g->y; p->w = g->width; p->h = g->height; p->bw = g->border_width; p->io = a->_class == XCB_WINDOW_CLASS_INPUT_OUTPUT; p->map = a->map_state == XCB_MAP_STATE_VIEWABLE; p->vis = a->visual;
	if (p->io) { xcb_render_pictvisual_t *pv = xcb_render_util_find_visual_format(PF, a->visual); p->fmt = pv ? pv->format : 0; p->argb = g->depth == 32; p->dmg = xcb_generate_id(C); xcb_damage_create(C, p->dmg, w, XCB_DAMAGE_REPORT_LEVEL_NON_EMPTY); xcb_shape_select_input(C, w, 1); shape_get(p); }
	put_above(p, sib); if (p->map && p->io) { bindw(p); dirt(p); } free(a); free(g);
}
static void shape_ovl(int whole) { if (whole) xcb_xfixes_set_window_shape_region(C, OVL, XCB_SHAPE_SK_BOUNDING, 0, 0, XCB_NONE); else { xcb_xfixes_region_t e = xcb_generate_id(C); xcb_xfixes_create_region(C, e, 0, NULL); xcb_xfixes_set_window_shape_region(C, OVL, XCB_SHAPE_SK_BOUNDING, 0, 0, e); xcb_xfixes_destroy_region(C, e); } }
static void all_dirty(void) { cairo_rectangle_int_t r = { 0, 0, SW, SH }; cairo_region_union_rectangle(DIRTY, &r); }
static void rdcopy(void); static int compose(cairo_region_t *d); static xcb_gcontext_t GC;
/* --fs hole: a full-screen window stays direct with small windows over it (a toast, the volume): the overlay is cut to those alone */
static int nsw;
static void hole_look(void)
{
	cairo_region_t *h = cairo_region_create(); Win *d = NULL; for (Win *t = top; t && fsm && !locked; t = t->down) { if (!t->map || !t->io) continue;
		if (!t->argb && !t->shaped && t->x <= 0 && t->y <= 0 && t->x + t->w + 2 * t->bw >= SW && t->y + t->h + 2 * t->bw >= SH) { d = t; break; } if (t->w * t->h > SW * SH / 4) break; cairo_region_t *g = wreg(t); cairo_region_union(h, g); cairo_region_destroy(g); }
	xcb_window_t want = d ? d->id : 0; if (want == unred && (!want || (HOLE && cairo_region_equal(h, HOLE)))) { cairo_region_destroy(h); return; }
	xcb_grab_server(C); if (unred && want != unred) { Win *u = find(unred); unred = 0; nsw++; if (u) { xcb_composite_redirect_window(C, u->id, XCB_COMPOSITE_REDIRECT_MANUAL); u->unred = 0; bindw(u); } all_dirty(); rdcopy(); shape_ovl(1); rdcopy(); }
	if (want) { if (want != unred) { nsw++; xcb_composite_unredirect_window(C, want, XCB_COMPOSITE_REDIRECT_MANUAL); d->unred = 1; rel(d); unred = want; }
		xcb_rectangle_t q[64]; int k = cairo_region_num_rectangles(h); if (k > 64) k = 64; cairo_rectangle_int_t c; for (int i = 0; i < k; i++) { cairo_region_get_rectangle(h, i, &c); q[i] = (xcb_rectangle_t){ c.x, c.y, c.width, c.height }; }
		cairo_region_union(DIRTY, h); compose(h); xcb_xfixes_region_t e = xcb_generate_id(C); xcb_xfixes_create_region(C, e, k, q); xcb_xfixes_set_window_shape_region(C, OVL, XCB_SHAPE_SK_BOUNDING, 0, 0, e); xcb_xfixes_destroy_region(C, e); xcb_copy_area(C, BACK, OVL, GC, 0, 0, 0, 0, SW, SH); }
	if (HOLE) cairo_region_destroy(HOLE); HOLE = h; xcb_ungrab_server(C); xcb_flush(C);
}
static void fs_look(void)
{
	if (fsm == 3) { hole_look(); return; }
	Win *t = top; while (t && !(t->map && t->io)) t = t->down; xcb_window_t want = fsm && !locked && t && !t->argb && !t->shaped && t->x <= 0 && t->y <= 0 && t->x + t->w + 2 * t->bw >= SW && t->y + t->h + 2 * t->bw >= SH ? t->id : 0;
	if (want == unred) return;
	if (unred) { Win *u = find(unred); unred = 0; nsw++;
		if (fsm == 1) { xcb_composite_redirect_window(C, u ? u->id : 0, XCB_COMPOSITE_REDIRECT_MANUAL); if (u) { u->unred = 0; bindw(u); } shape_ovl(1); all_dirty(); }
		else { /* safe: redirected again (the server copies the screen's own pixels into its picture), painted whole, and only then the overlay back over it */
			xcb_grab_server(C); if (u) { xcb_composite_redirect_window(C, u->id, XCB_COMPOSITE_REDIRECT_MANUAL); u->unred = 0; bindw(u); } all_dirty(); rdcopy(); shape_ovl(1); rdcopy(); xcb_ungrab_server(C); } }
	if (want) { Win *u = t; if (fsm == 1) { shape_ovl(0); xcb_composite_unredirect_window(C, want, XCB_COMPOSITE_REDIRECT_MANUAL); }
		else { xcb_grab_server(C); xcb_composite_unredirect_window(C, want, XCB_COMPOSITE_REDIRECT_MANUAL); shape_ovl(0); xcb_ungrab_server(C); }
		u->unred = 1; rel(u); unred = want; nsw++; }
	xcb_flush(C);
}
static int allowed(Win *p) { if (!locked) return 1; for (int i = 0; i < nok; i++) if (ok_ids[i] == p->id) return 1; return 0; }
static int compose(cairo_region_t *d)   /* D painted into the back buffer; 0 if nothing of it can be seen */
{
	cairo_region_t *rem = cairo_region_copy(d); static struct { Win *p; cairo_region_t *r; } L[512]; int n = 0; cairo_rectangle_int_t sc = { 0, 0, SW, SH }; cairo_region_intersect_rectangle(rem, &sc);
	for (Win *p = top; p && n < 512; p = p->down) { if (!p->map || !p->pic || !allowed(p)) continue; if (cairo_region_is_empty(rem)) break; cairo_region_t *r = wreg(p); cairo_region_intersect(r, rem); if (cairo_region_is_empty(r)) { cairo_region_destroy(r); continue; }
		L[n].p = p; L[n++].r = r; if (!p->argb && occl) cairo_region_subtract(rem, r); }
	xcb_rectangle_t q[1024]; cairo_rectangle_int_t c;
	int nr = cairo_region_num_rectangles(rem); if (nr) { for (int i = 0; i < nr && i < 1024; i++) { cairo_region_get_rectangle(rem, i, &c); q[i] = (xcb_rectangle_t){ c.x, c.y, c.width, c.height }; } xcb_render_set_picture_clip_rectangles(C, BP, 0, 0, 1, (xcb_rectangle_t[]){{ 0, 0, SW, SH }}); xcb_render_fill_rectangles(C, XCB_RENDER_PICT_OP_SRC, BP, (xcb_render_color_t){ 0, 0, 0, 0xffff }, nr, q); }
	for (int i = n - 1; i >= 0; i--) { Win *p = L[i].p; int k = cairo_region_num_rectangles(L[i].r);
		if (cairo_p) { cairo_t *cr = cairo_create(BCS); for (int j = 0; j < k; j++) { cairo_region_get_rectangle(L[i].r, j, &c); cairo_rectangle(cr, c.x, c.y, c.width, c.height); } cairo_clip(cr); cairo_surface_mark_dirty(p->cs); cairo_set_operator(cr, p->argb ? CAIRO_OPERATOR_OVER : CAIRO_OPERATOR_SOURCE); cairo_set_source_surface(cr, p->cs, p->x, p->y); cairo_paint(cr); cairo_destroy(cr); }
		else { if (k > 1024) k = 1024; for (int j = 0; j < k; j++) { cairo_region_get_rectangle(L[i].r, j, &c); q[j] = (xcb_rectangle_t){ c.x, c.y, c.width, c.height }; } xcb_render_set_picture_clip_rectangles(C, BP, 0, 0, k, q);
			cairo_region_get_extents(L[i].r, &c); xcb_render_composite(C, p->argb ? XCB_RENDER_PICT_OP_OVER : XCB_RENDER_PICT_OP_SRC, p->pic, XCB_NONE, BP, c.x - p->x, c.y - p->y, 0, 0, c.x, c.y, c.width, c.height); }
		cairo_region_destroy(L[i].r); }
	if (cairo_p) cairo_surface_flush(BCS);
	cairo_region_destroy(rem); return n || nr;
}
static void rdcopy(void) { cairo_region_t *d = cairo_region_create_rectangle(&(cairo_rectangle_int_t){ 0, 0, SW, SH }); compose(d); cairo_region_destroy(d); xcb_copy_area(C, BACK, OVL, GC, 0, 0, 0, 0, SW, SH); }
static void collect(void)
{
	static struct { Win *p; xcb_xfixes_region_t r; xcb_xfixes_fetch_region_cookie_t k; } H[512]; int n = 0;
	for (Win *p = bot; p && n < 512; p = p->up) if (p->hurt) { p->hurt = 0; H[n].p = p; H[n].r = xcb_generate_id(C); xcb_xfixes_create_region(C, H[n].r, 0, NULL); xcb_damage_subtract(C, p->dmg, XCB_NONE, H[n].r); H[n].k = xcb_xfixes_fetch_region(C, H[n].r); xcb_xfixes_destroy_region(C, H[n].r); n++; }
	for (int i = 0; i < n; i++) { xcb_xfixes_fetch_region_reply_t *r = xcb_xfixes_fetch_region_reply(C, H[i].k, NULL); if (!r) continue; Win *p = H[i].p; cairo_region_t *g = cairo_region_create(); xcb_rectangle_t *q = xcb_xfixes_fetch_region_rectangles(r);
		for (int j = 0; j < xcb_xfixes_fetch_region_rectangles_length(r); j++) { cairo_rectangle_int_t c = { q[j].x + p->x + p->bw, q[j].y + p->y + p->bw, q[j].width, q[j].height }; cairo_region_union_rectangle(g, &c); } free(r);
		/* what is wholly behind opaque windows is not worth a paint */
		if (occl) for (Win *o = p->up; o && !cairo_region_is_empty(g); o = o->up) if (o->map && o->pic && !o->argb && allowed(o)) { cairo_region_t *w = wreg(o); cairo_region_subtract(g, w); cairo_region_destroy(w); }
		if (p->map && !p->unred && allowed(p)) cairo_region_union(DIRTY, g); cairo_region_destroy(g); }
}
static void frame(void)
{
	double t0 = now(); collect(); if (cairo_region_is_empty(DIRTY) || (unred && fsm != 3)) { cairo_region_destroy(DIRTY); DIRTY = cairo_region_create(); return; }
	if (compose(DIRTY)) { int k = cairo_region_num_rectangles(DIRTY); if (k > 1024) k = 1024; static xcb_rectangle_t q[1024]; cairo_rectangle_int_t c; for (int j = 0; j < k; j++) { cairo_region_get_rectangle(DIRTY, j, &c); q[j] = (xcb_rectangle_t){ c.x, c.y, c.width, c.height }; }
		xcb_xfixes_region_t u = xcb_generate_id(C); xcb_xfixes_create_region(C, u, k, q); xcb_present_pixmap(C, OVL, BACK, ++serial, XCB_NONE, u, 0, 0, XCB_NONE, XCB_NONE, XCB_NONE, XCB_PRESENT_OPTION_COPY, 0, 0, 0, 0, NULL); xcb_xfixes_destroy_region(C, u); pend = 1; }
	cairo_region_destroy(DIRTY); DIRTY = cairo_region_create(); free(xcb_get_input_focus_reply(C, xcb_get_input_focus(C), NULL)); if (npaint < 200000) paint_ms[npaint++] = now() - t0;
}
static int eid;
static void event(xcb_generic_event_t *e)
{
	int t = e->response_type & 0x7f; Win *p; nevt++;
	if (t == dev) { xcb_damage_notify_event_t *d = (void *)e; if ((p = find(d->drawable))) p->hurt = 1; }
	else if (t == XCB_CREATE_NOTIFY) { xcb_create_notify_event_t *c = (void *)e; if (c->parent == ROOT) add(c->window, top ? top->id : 0); }
	else if (t == XCB_DESTROY_NOTIFY || t == XCB_REPARENT_NOTIFY) { xcb_window_t w = t == XCB_DESTROY_NOTIFY ? ((xcb_destroy_notify_event_t *)e)->window : ((xcb_reparent_notify_event_t *)e)->window; if (t == XCB_REPARENT_NOTIFY && ((xcb_reparent_notify_event_t *)e)->parent == ROOT) { add(w, top ? top->id : 0); return; }
		if ((p = find(w))) { if (p->map) dirt(p); rel(p); if (t == XCB_REPARENT_NOTIFY && p->dmg) xcb_damage_destroy(C, p->dmg); unlink_(p); if (p->shape) cairo_region_destroy(p->shape); if (unred == w) { unred = 0; if (HOLE) { cairo_region_destroy(HOLE); HOLE = NULL; } shape_ovl(1); all_dirty(); } free(p); } }
	else if (t == XCB_MAP_NOTIFY) { if ((p = find(((xcb_map_notify_event_t *)e)->window)) && !p->map) { p->map = 1; if (p->io) { bindw(p); dirt(p); } } }
	else if (t == XCB_UNMAP_NOTIFY) { if ((p = find(((xcb_unmap_notify_event_t *)e)->window)) && p->map) { p->map = 0; if (p->io) dirt(p); rel(p); } }
	else if (t == XCB_CONFIGURE_NOTIFY) { xcb_configure_notify_event_t *c = (void *)e; if (!(p = find(c->window))) return; int sz = c->width != p->w || c->height != p->h || c->border_width != p->bw, mv = c->x != p->x || c->y != p->y, st = (p->down ? p->down->id : 0) != c->above_sibling; if (p->map && p->io && (sz || mv)) dirt(p);
		p->x = c->x; p->y = c->y; p->w = c->width; p->h = c->height; p->bw = c->border_width; if (st) { unlink_(p); put_above(p, c->above_sibling); } if (sz) { rel(p); bindw(p); } if (p->map && p->io) dirt(p); }
	else if (t == eid) { xcb_shape_notify_event_t *s = (void *)e; if (s->shape_kind == XCB_SHAPE_SK_BOUNDING && (p = find(s->affected_window))) { if (p->map) dirt(p); shape_get(p); if (p->map) dirt(p); } }
	else if (t == XCB_GE_GENERIC && ((xcb_ge_generic_event_t *)e)->extension == pop) { xcb_present_complete_notify_event_t *c = (void *)e; if (c->event_type == XCB_PRESENT_COMPLETE_NOTIFY && c->serial == serial) { pend = 0; double n = now(); if (last_done && n - last_done > gap_max) gap_max = n - last_done; last_done = n; } }
}
static void loop(int stalls)
{
	double tn = now() + every, t_end = now() + secs * 1e3; static int lk;
	while (!quit && now() < t_end && !xcb_connection_has_error(C)) {
		xcb_generic_event_t *e; while ((e = xcb_poll_for_event(C))) { event(e); free(e); }
		while (wedge) usleep(20000);
		if (lk != locked) { pthread_mutex_lock(&MX); lk = locked; all_dirty(); pthread_mutex_unlock(&MX); }
		fs_look(); int hurt = 0; for (Win *p = bot; p; p = p->up) hurt |= p->hurt;
		if (!pend && (hurt || !cairo_region_is_empty(DIRTY))) frame();
		xcb_flush(C); if (stalls && stall && now() >= tn) { usleep(stall * 1000); tn = now() + every; }
		double w = t_end - now(); if (stalls && stall && tn - now() < w) w = tn - now(); if (w < 0) w = 0;
		if ((e = xcb_poll_for_queued_event(C))) { event(e); free(e); continue; }
		struct pollfd f[2] = {{ xcb_get_file_descriptor(C), POLLIN, 0 }, { EFD, POLLIN, 0 }}; poll(f, 2, (int)w + 1); if (f[1].revents) { uint64_t v; if (read(EFD, &v, 8)) {} }
	}
}
static void *thr(void *a) { (void)a; loop(0); return NULL; }
static int dc(const void *a, const void *b) { double x = *(double *)a, y = *(double *)b; return x < y ? -1 : x > y; }
static void *ctl(void *a)
{
	(void)a; char l[400]; uint64_t one = 1; while (fgets(l, sizeof l, stdin)) {
		if (!strncmp(l, "lock ", 5)) { pthread_mutex_lock(&MX); nok = 0; for (char *t = strtok(l + 5, ",\n"); t && nok < 16; t = strtok(NULL, ",\n")) ok_ids[nok++] = strtoul(t, NULL, 0); locked = 1; pthread_mutex_unlock(&MX); }
		else if (!strncmp(l, "unlock", 6)) locked = 0; else if (!strncmp(l, "wedge", 5)) wedge = 1; else if (!strncmp(l, "quit", 4)) quit = 1; else if (!strncmp(l, "cut", 3)) shutdown(xcb_get_file_descriptor(C), SHUT_RDWR); if (write(EFD, &one, 8)) {} } return NULL;
}
static double xcpu(int pid) { char p[64], b[1024]; if (pid <= 0) return 0; snprintf(p, sizeof p, "/proc/%d/stat", pid); FILE *f = fopen(p, "r"); if (!f) return 0; size_t n = fread(b, 1, sizeof b - 1, f); fclose(f); b[n] = 0; unsigned long u = 0, s = 0; sscanf(strrchr(b, ')') + 2, "%*c %*d %*d %*d %*d %*d %*u %*u %*u %*u %*u %lu %lu", &u, &s); return (double)(u + s) / sysconf(_SC_CLK_TCK); }
int main(int c, char **v)
{
	int xp = 0; for (int i = 1; i < c; i++) { char *n = i + 1 < c ? v[i + 1] : ""; if (!strcmp(v[i], "--painter")) cairo_p = !strcmp(n, "cairo"), i++; else if (!strcmp(v[i], "--occl")) occl = atoi(n), i++; else if (!strcmp(v[i], "--same-loop")) same = 1; else if (!strcmp(v[i], "--stall")) stall = atof(n), i++; else if (!strcmp(v[i], "--every")) every = atof(n), i++;
		else if (!strcmp(v[i], "--fs")) fsm = !strcmp(n, "none") ? 0 : !strcmp(n, "naive") ? 1 : !strcmp(n, "hole") ? 3 : 2, i++; else if (!strcmp(v[i], "--secs")) secs = atof(n), i++; else if (!strcmp(v[i], "--xpid")) xp = atoi(n), i++; }
	C = xcb_connect(NULL, NULL); if (xcb_connection_has_error(C)) return 2; SC = xcb_setup_roots_iterator(xcb_get_setup(C)).data; ROOT = SC->root; SW = SC->width_in_pixels; SH = SC->height_in_pixels; EFD = eventfd(0, 0);
	free(xcb_composite_query_version_reply(C, xcb_composite_query_version(C, 0, 4), NULL)); free(xcb_damage_query_version_reply(C, xcb_damage_query_version(C, 1, 1), NULL)); free(xcb_xfixes_query_version_reply(C, xcb_xfixes_query_version(C, 5, 0), NULL)); free(xcb_present_query_version_reply(C, xcb_present_query_version(C, 1, 2), NULL));
	dev = xcb_get_extension_data(C, &xcb_damage_id)->first_event; pop = xcb_get_extension_data(C, &xcb_present_id)->major_opcode; eid = xcb_get_extension_data(C, &xcb_shape_id)->first_event; PF = xcb_render_util_query_formats(C);
	xcb_grab_server(C); xcb_generic_error_t *er = xcb_request_check(C, xcb_composite_redirect_subwindows_checked(C, ROOT, XCB_COMPOSITE_REDIRECT_MANUAL)); if (er) { puts("refused"); return 3; }
	uint32_t m = XCB_EVENT_MASK_SUBSTRUCTURE_NOTIFY; xcb_change_window_attributes(C, ROOT, XCB_CW_EVENT_MASK, &m); xcb_composite_get_overlay_window_reply_t *o = xcb_composite_get_overlay_window_reply(C, xcb_composite_get_overlay_window(C, ROOT), NULL); OVL = o->overlay_win;
	{ xcb_xfixes_region_t z = xcb_generate_id(C); xcb_xfixes_create_region(C, z, 0, NULL); xcb_xfixes_set_window_shape_region(C, OVL, XCB_SHAPE_SK_INPUT, 0, 0, z); xcb_xfixes_destroy_region(C, z); }
	BACK = xcb_generate_id(C); xcb_create_pixmap(C, SC->root_depth, BACK, ROOT, SW, SH); BP = xcb_generate_id(C); xcb_render_create_picture(C, BP, BACK, xcb_render_util_find_visual_format(PF, SC->root_visual)->format, 0, NULL); BCS = cairo_xcb_surface_create(C, BACK, vt(SC->root_visual), SW, SH);
	GC = xcb_generate_id(C); xcb_create_gc(C, GC, BACK, 0, NULL); xcb_present_select_input(C, xcb_generate_id(C), OVL, XCB_PRESENT_EVENT_MASK_COMPLETE_NOTIFY); DIRTY = cairo_region_create();
	xcb_query_tree_reply_t *q = xcb_query_tree_reply(C, xcb_query_tree(C, ROOT), NULL); xcb_window_t *k = xcb_query_tree_children(q); for (int i = 0; i < xcb_query_tree_children_length(q); i++) add(k[i], top ? top->id : 0);
	rdcopy(); xcb_ungrab_server(C); xcb_flush(C); printf("up ovl=%x\n", OVL); fflush(stdout);
	double t0 = now(), x0 = xcpu(xp); struct rusage r0, r1; getrusage(RUSAGE_SELF, &r0); pthread_t ct, pt; pthread_create(&ct, NULL, ctl, NULL);
	if (same) loop(1); else { pthread_create(&pt, NULL, thr, NULL); while (!quit && now() - t0 < secs * 1e3) usleep(50000); if (!wedge) pthread_join(pt, NULL); }
	double el = (now() - t0) / 1e3; getrusage(RUSAGE_SELF, &r1); double me = (r1.ru_utime.tv_sec - r0.ru_utime.tv_sec) + (r1.ru_stime.tv_sec - r0.ru_stime.tv_sec) + (r1.ru_utime.tv_usec - r0.ru_utime.tv_usec + r1.ru_stime.tv_usec - r0.ru_stime.tv_usec) / 1e6; long pm = 0; for (Win *p = bot; p; p = p->up) if (p->pix) pm += (long)p->w * p->h * 4;
	qsort(paint_ms, npaint, sizeof *paint_ms, dc); printf("painter=%s occl=%d same=%d stall=%g paints=%d fps=%.1f paint p50 %.2f p95 %.2f ms, longest gap between frames %.0f ms, own %.1f%% X %.1f%%, events %d, pictures %.1f MB, switches %d\n", cairo_p ? "cairo" : "raw", occl, same, stall, npaint, npaint / el, npaint ? paint_ms[npaint / 2] : 0, npaint ? paint_ms[(int)(npaint * .95)] : 0, gap_max, 100 * me / el, 100 * (xcpu(xp) - x0) / el, nevt, pm / 1048576., nsw);
	fflush(stdout); _exit(0);
}
