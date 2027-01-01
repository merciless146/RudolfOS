/* rudolf-settings: Personalize › Account picture (1.6.5, docs/plan-1.6.5.md Part 28), desktop/faces165.js's page: the plain figure, nineteen pictures
 * of ours (/lib/faces/NAME.png) or one of the person's own, kept in bd95face:ACCT as the page keeps it ("p:NAME", or a JPEG of 256 points as
 * data:), at once. face_draw: the same picture wherever the page shows it here (User Settings' accounts, the lock screen's preview). GPL-2.0-or-later */
#include <math.h>
#include <string.h>
#include "settings.h"

static const char *const FACES[][2] = { { "", "Plain" }, { "deer", "Rudolf" }, { "fox", "Fox" }, { "cat", "Cat" }, { "owl", "Owl" }, { "bear", "Bear" }, { "penguin", "Penguin" }, { "mountain", "Mountains" }, { "wave", "Wave" }, { "moon", "Moon" }, { "sun", "Sun" },
	{ "tree", "Tree" }, { "flower", "Flower" }, { "snow", "Snowflake" }, { "planet", "Planet" }, { "rocket", "Rocket" }, { "robot", "Robot" }, { "music", "Music" }, { "game", "Controller" }, { "cup", "Coffee" } };
#define NF ((int)G_N_ELEMENTS(FACES))
static GdkPixbuf *pix_of(const char *b, gsize n)
{
	GdkPixbufLoader *l = gdk_pixbuf_loader_new(); GdkPixbuf *p = NULL; if (gdk_pixbuf_loader_write(l, (const guchar *)b, n, NULL) && gdk_pixbuf_loader_close(l, NULL)) { p = gdk_pixbuf_loader_get_pixbuf(l); if (p) g_object_ref(p); } else gdk_pixbuf_loader_close(l, NULL);
	g_object_unref(l); return p;
}
static int face_n(const char *k) { for (int i = 1; i < NF; i++) if (!strcmp(FACES[i][0], k)) return i; return 0; }
static GdkPixbuf *preset(int i)
{
	static GdkPixbuf *P[G_N_ELEMENTS(FACES)]; if (i < 1 || i >= NF) return NULL;
	if (!P[i]) { char u[64], *o = NULL; size_t n = 0; snprintf(u, sizeof u, "/lib/faces/%s.png", FACES[i][0]); if (rui_http("GET", u, NULL, 0, &o, &n) == 200 && o) P[i] = pix_of(o, n); g_free(o); }
	return P[i];
}
/* the account's: which (0 the plain one, -1 its own) and the picture (the caller's) */
static int face_of(const char *id, GdkPixbuf **pb)
{
	*pb = NULL; if (!id || !*id || !strcmp(id, "guest")) return 0; char k[120]; snprintf(k, sizeof k, "bd95face:%s", id); RuiJ *o = set_ls_get(k); const char *v = set_jstr(o, "x", ""); int w = 0;
	if (strlen(v) > 300000) v = "";
	if (!strncmp(v, "p:", 2)) { w = face_n(v + 2); *pb = preset(w); if (*pb) g_object_ref(*pb); else w = 0; }
	else if (g_str_has_prefix(v, "data:image/jpeg;base64,") || g_str_has_prefix(v, "data:image/png;base64,")) { gsize n = 0; guchar *b = g_base64_decode(strchr(v, ',') + 1, &n); *pb = pix_of((char *)b, n); g_free(b); w = *pb ? -1 : 0; }
	rui_jfree(o); return w;
}
static void circle(cairo_t *cr, GdkPixbuf *p, double cx, double cy, double s)
{
	double w = gdk_pixbuf_get_width(p), h = gdk_pixbuf_get_height(p), k = s / fmin(w, h); cairo_save(cr); cairo_scale(cr, s_z(), s_z()); cairo_new_path(cr); cairo_arc(cr, cx, cy, s / 2, 0, 2 * M_PI); cairo_clip(cr); cairo_translate(cr, cx - w * k / 2, cy - h * k / 2); cairo_scale(cr, k, k);
	gdk_cairo_set_source_pixbuf(cr, p, 0, 0); cairo_pattern_set_filter(cairo_get_source(cr), CAIRO_FILTER_GOOD); cairo_paint(cr); cairo_restore(cr);
}
int face_draw(cairo_t *cr, const char *id, double cx, double cy, double s) { GdkPixbuf *p; if (!face_of(id, &p)) return 0; circle(cr, p, cx, cy, s); g_object_unref(p); return 1; }

static int guest(void) { return !ACCT[0] || !strcmp(ROLE, "guest"); }
static char *MSG; static GtkWidget *B[G_N_ELEMENTS(FACES)];
static void again(void) { set_show_keep(set_page()); }
static void tell(const char *t) { g_free(MSG); MSG = g_strdup(t); set_note("face say %s", t); again(); }
static void keep(const char *json)
{
	char k[120]; snprintf(k, sizeof k, "bd95face:%s", ACCT); g_free(MSG); MSG = NULL; if (json) set_ls_set(k, json); else set_ls_del(k); set_note("face %.24s", json ? json : "plain"); again();
}
/* (the picture's middle, a square, 256 points, turned as the camera says; a clear ground becomes the plain figure's grey: faceOwn) */
static void own(GdkPixbuf *src, const char *name)
{
	(void)name; GdkPixbuf *p = gdk_pixbuf_apply_embedded_orientation(src); double w = gdk_pixbuf_get_width(p), h = gdk_pixbuf_get_height(p), k = 256 / fmin(w, h); GdkPixbuf *q = gdk_pixbuf_new(GDK_COLORSPACE_RGB, FALSE, 8, 256, 256); gdk_pixbuf_fill(q, 0x64748bff);
	gdk_pixbuf_composite(p, q, 0, 0, 256, 256, -(w * k - 256) / 2, -(h * k - 256) / 2, k, k, k < 1 ? GDK_INTERP_HYPER : GDK_INTERP_BILINEAR, 255); gchar *b = NULL; gsize n = 0; int ok = gdk_pixbuf_save_to_buffer(q, &b, &n, "jpeg", NULL, "quality", "90", NULL); g_object_unref(p); g_object_unref(q);
	if (!ok) { tell("This file is not a picture Rudolf OS can show."); return; } char *e = g_base64_encode((guchar *)b, n), *j = g_strdup_printf("\"data:image/jpeg;base64,%s\"", e); g_free(b); g_free(e); keep(j); g_free(j);
}
static void on_face(GtkButton *b, gpointer d) { (void)b; int i = GPOINTER_TO_INT(d); if (guest()) return; if (!i) { keep(NULL); return; } char j[40]; snprintf(j, sizeof j, "\"p:%s\"", FACES[i][0]); keep(j); }
static void on_own(GtkButton *b, gpointer d) { (void)b; (void)d; if (!guest()) pk_choose("Choose a picture", own, tell); }
static void plain(cairo_t *cr, double cx, double cy, double s, double px)
{
	cairo_save(cr); cairo_scale(cr, s_z(), s_z()); cairo_set_source_rgb(cr, 0x64 / 255.0, 0x74 / 255.0, 0x8b / 255.0); cairo_new_path(cr); cairo_arc(cr, cx, cy, s / 2, 0, 2 * M_PI); cairo_fill(cr); cairo_restore(cr); double w; s_lines("👤", px, 400, 0, &w); cairo_set_source_rgb(cr, 1, 1, 1); s_text(cr, "👤", cx - w / 2, cy - s_lh(px, 400) / 2, px, 400, 0, 0);
}
/* .fcnow: the picture as it is, 96 points, the name (600 18px) and which it is */
static double now_lay(void *d, double x, double y, double w) { p_place(d, x, y, w, 96); return 96; }
static gboolean now_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	(void)w; (void)d; GdkPixbuf *p; int k = guest() ? (p = NULL, 0) : face_of(ACCT, &p); if (p) { circle(cr, p, 48, 48, 96); g_object_unref(p); } else plain(cr, 48, 48, 96, 54);
	double h1 = s_lh(18, 600), h2 = fmax(18, s_lh(13, 400)), y = 48 - (h1 + h2) / 2; s_col(cr, "fg", 1); s_text(cr, ME, 112, y, 18, 600, 0, 0); s_col(cr, "msg", 1); s_text(cr, guest() ? "A guest has no picture." : k < 0 ? "Your own picture" : k ? FACES[k][1] : "The plain picture", 112, y + h1, 13, 400, 0, 0); return TRUE;
}
/* .fcg: ten to a row, 44 points, 10 between; the chosen one in a ring of the accent's colour */
static double grid_lay(void *d, double x, double y, double w) { (void)d; (void)w; for (int i = 0; i < NF; i++) p_place(B[i], x + i % 10 * 54 - 5, y + i / 10 * 54 - 5, 54, 54); return 2 * 44 + 10; }
static gboolean b_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	int i = GPOINTER_TO_INT(d); GdkPixbuf *o; int k = guest() ? (o = NULL, 0) : face_of(ACCT, &o), on = k == i; if (o) g_object_unref(o); if (guest()) cairo_push_group(cr);
	GdkPixbuf *p = preset(i); if (p) circle(cr, p, 27, 27, 44); else plain(cr, 27, 27, 44, 24);
	if (on || gtk_widget_has_visible_focus(w)) { cairo_save(cr); cairo_scale(cr, s_z(), s_z()); s_col(cr, "ac", 1); cairo_set_line_width(cr, 3); cairo_new_path(cr); cairo_arc(cr, 27, 27, 25.5, 0, 2 * M_PI); cairo_stroke(cr); cairo_restore(cr); }
	if (guest()) { cairo_pop_group_to_source(cr); cairo_paint_with_alpha(cr, .5); } return TRUE;
}
void page_ps_face(void)
{
	p_h3("Account picture"); GtkWidget *a = gtk_drawing_area_new(); g_signal_connect(a, "draw", G_CALLBACK(now_draw), NULL); p_put(a); p_custom(now_lay, a, 4, 14); p_label_named("fcnow", a);
	p_h4("Choose a picture");
	for (int i = 0; i < NF; i++) { GtkWidget *b = B[i] = gtk_button_new(); g_signal_connect(b, "draw", G_CALLBACK(b_draw), GINT_TO_POINTER(i)); g_signal_connect(b, "clicked", G_CALLBACK(on_face), GINT_TO_POINTER(i)); gtk_widget_set_tooltip_text(b, FACES[i][1]); atk_object_set_name(gtk_widget_get_accessible(b), FACES[i][1]);
		gtk_widget_set_sensitive(b, !guest()); p_put(b); char n[24]; snprintf(n, sizeof n, "fc_%s", i ? FACES[i][0] : "plain"); p_label_named(n, b); }
	p_custom(grid_lay, NULL, 8, 12);
	p_h4("Your own"); { const char *L[1] = { "Choose from your files…" }; GCallback C[1] = { G_CALLBACK(on_own) }; GtkWidget *r = p_buttons(L, 1, C, NULL); if (guest()) gtk_widget_set_sensitive(r, FALSE); p_label_named("fco", r); }
	p_label_named("fcm", p_msg_m(MSG ? MSG : "", 0, 10, 13));
	p_msg_m("It is shown on the lock screen, in the Start menu and in User Settings. Anyone at this computer can see it while your account is locked, so it is kept outside your encrypted files.", 0, 10, 13);
}
