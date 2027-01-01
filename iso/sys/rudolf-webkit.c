/*
 * rudolf-webkit - the Rudolf OS desktop in WebKit (WebKitGTK 4.1) instead of Chromium (1.5.7, plan Part 4).
 *
 * System Settings › Desktop engine › Lite: the session starts this instead of Chromium's kiosk, as the desktop user,
 * in the desktop's memory group:   rudolf-webkit --rudolf-kiosk --size=WxH [--draw=gpu|mixed|soft] http://127.0.0.1:8080/
 * One window without a frame, class RudolfDesktop (rudolf-display keeps it exactly full screen, as Chromium's), the
 * page's own data in ~/.rudolf-webkit (at start the desktop loads rudolfd's mirror of its databases, as the shell
 * does). A website the page would load as the whole desktop is refused. A page that stopped (its process ended) is
 * loaded again. The camera, the microphone and notifications are allowed for the desktop: it asks the person itself.
 *
 * 1.5.8 (plan Part 9): Oracle's tabs are real WebKit pages, as the shell (iso/shell/shell.js) makes them real Chromium
 * pages with the Standard engine, and with the same messages, so the desktop's side (tabs26.js) is the same:
 *   the page -> here   window.webkit.messageHandlers.rudolfShell.postMessage({rudolfShell: 'tab', op, tid, ...})
 *   here -> the page   window.__rwkIn({rudolfShell: 'hello' | 'tabev' | 'log' | 'cleared' | 'pong', ...})
 * Each tab is a web view laid over the desktop's (a GtkOverlay) exactly where Oracle draws the page, with the parts
 * the desktop covers (menus, other windows) cut out of it (the shape of its own window). Each Rudolf OS account has
 * its own cookies and site storage (~/.rudolf-webkit/web/<part>). A page's new window becomes a tab with its opener
 * kept (sign-in pop-ups). Alerts, confirms and prompts, and the camera, microphone and location, are asked by the
 * desktop. Downloads go where Chromium's go (/run/rudolf/dl/.incoming, filed by the desktop), as NAME.crdownload
 * until they are complete. Fullscreen video fills the screen. The firewall applies to every page and frame a tab
 * loads. Flash content gets Ruffle. Widevine sites stay Chromium's (the desktop sends them to its window).
 *
 * WebKitGTK and what it needs (its helper processes, GStreamer's basic plug-ins, GLib's TLS module) are in the base
 * layer (systools/addwebkit.sh). Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#include <gtk/gtk.h>
#include <webkit2/webkit2.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/random.h>
#include "rudolf-fp.h"
#include "fcrgba.h"     /* (1.6.4 Part 27: the text's smoothing as fontconfig asks, subpixel or grey, as Chromium's) */

static const char *url = "http://127.0.0.1:8080/";
static GtkWidget *win, *overlay, *desk;
static int desk_ready;
/* 1.5.8: how the desktop draws, from Settings › Display › Graphics card (the session passes --draw=):
     gpu    the graphics card draws everything ("Use it for games and the desktop")
     mixed  the processor draws the contents, on several cores, and the graphics card puts the layers together and
            moves them ("Use it for games and Linux apps", the default). On the Vivobook, gpu took some 400 MB more at
            rest (graphics memory lent from RAM, still growing after 15 minutes); software alone stuttered.
            1.6.1: the desktop page's contents only; Oracle's tabs are drawn by the graphics card (desk_cpu_paint)
     soft   the processor does both, with lighter effects (no shadows or blurs) to keep it smooth (no graphics card) */
enum { DRAW_GPU, DRAW_MIXED, DRAW_SOFT };
static int DRAW = DRAW_GPU;
static WebKitHardwareAccelerationPolicy HWPOL = WEBKIT_HARDWARE_ACCELERATION_POLICY_ON_DEMAND;
static const char *LIGHT_CSS = "*,*::before,*::after{box-shadow:none!important;text-shadow:none!important;"
	"backdrop-filter:none!important;-webkit-backdrop-filter:none!important}";
static guint hello_timer;

/* ------------------------------------------------------------------ small helpers */
static void json_str(GString *s, const char *v)
{
	g_string_append_c(s, '"');
	for (const unsigned char *c = (const unsigned char *)(v ? v : ""); *c; c++) {
		if (*c == '"' || *c == '\\') { g_string_append_c(s, '\\'); g_string_append_c(s, *c); }
		else if (*c == '\n') g_string_append(s, "\\n"); else if (*c == '\r') g_string_append(s, "\\r"); else if (*c == '\t') g_string_append(s, "\\t");
		else if (*c < 0x20) g_string_append_printf(s, "\\u%04x", *c);
		else if (*c == 0xe2 && c[1] == 0x80 && (c[2] == 0xa8 || c[2] == 0xa9)) { g_string_append_printf(s, "\\u%04x", c[2] == 0xa8 ? 0x2028 : 0x2029); c += 2; }
		else g_string_append_c(s, *c);
	}
	g_string_append_c(s, '"');
}
/* a message to the desktop page: window.__rwkIn(JSON) */
static void to_desk(GString *m)
{
	if (!desk_ready) { g_string_free(m, TRUE); return; }
	char *js = g_strdup_printf("window.__rwkIn&&window.__rwkIn(%s)", m->str);
	webkit_web_view_run_javascript(WEBKIT_WEB_VIEW(desk), js, NULL, NULL, NULL);
	g_free(js); g_string_free(m, TRUE);
}
static void note(const char *fmt, ...)
{
	va_list a; va_start(a, fmt); char *t = g_strdup_vprintf(fmt, a); va_end(a);
	fprintf(stderr, "rudolf-webkit: %s\n", t);
	GString *m = g_string_new("{\"rudolfShell\":\"log\",\"m\":"); json_str(m, t); g_string_append_c(m, '}'); to_desk(m); g_free(t);
}
static char *jstr(JSCValue *o, const char *k)
{
	JSCValue *v = jsc_value_object_get_property(o, k); char *r = NULL;
	if (v && jsc_value_is_string(v)) r = jsc_value_to_string(v);
	if (v) g_object_unref(v); return r;
}
static double jnum(JSCValue *o, const char *k, double d)
{
	JSCValue *v = jsc_value_object_get_property(o, k); double r = d;
	if (v && jsc_value_is_number(v)) r = jsc_value_to_double(v);
	if (v) g_object_unref(v); return r;
}
static int jbool(JSCValue *o, const char *k)
{
	JSCValue *v = jsc_value_object_get_property(o, k); int r = v && jsc_value_to_boolean(v);
	if (v) g_object_unref(v); return r;
}
static int http_url(const char *u) { return u && (!strncmp(u, "http://", 7) || !strncmp(u, "https://", 8)); }

/* ------------------------------------------------------------------ the firewall (the desktop sends its rules) */
static struct { int on; char mode[16]; char **block, **trust; } FW;
static char *host_of(const char *u)
{
	const char *p = strstr(u ? u : "", "://"); if (!p) return g_strdup(""); p += 3;
	const char *e = p + strcspn(p, "/?#"); const char *at = memchr(p, '@', e - p); if (at) p = at + 1;
	const char *c = p; if (*c == '[') { const char *b = memchr(c, ']', e - c); if (b) e = b + 1; } else { const char *col = memchr(c, ':', e - c); if (col) e = col; }
	return g_ascii_strdown(p, e - p);
}
static int host_in(const char *h, char **l)
{
	for (int i = 0; l && l[i]; i++) { size_t n = strlen(h), m = strlen(l[i]); if (!strcmp(h, l[i]) || (n > m && h[n - m - 1] == '.' && !strcmp(h + n - m, l[i]))) return 1; }
	return 0;
}
static const char *fw_why(const char *u)
{
	if (!FW.on || !u || (strncmp(u, "http", 4) && strncmp(u, "ws", 2))) return NULL;
	if (!strcmp(FW.mode, "lock")) return "All internet access is blocked by the firewall.";
	char *h = host_of(u); const char *r = NULL;
	if (host_in(h, FW.block)) r = "This site is on the blocked list.";
	else if (!strcmp(FW.mode, "trusted") && !host_in(h, FW.trust)) r = "This site is not on the trusted list.";
	g_free(h); return r;
}
static char **str_list(JSCValue *o, const char *k)
{
	JSCValue *a = jsc_value_object_get_property(o, k); GPtrArray *p = g_ptr_array_new();
	if (a && jsc_value_is_array(a)) for (guint i = 0; i < 2000; i++) {
		JSCValue *v = jsc_value_object_get_property_at_index(a, i); if (!v || jsc_value_is_undefined(v)) { if (v) g_object_unref(v); break; }
		char *s = jsc_value_to_string(v); g_ptr_array_add(p, g_ascii_strdown(s, -1)); g_free(s); g_object_unref(v);
	}
	if (a) g_object_unref(a); g_ptr_array_add(p, NULL); return (char **)g_ptr_array_free(p, FALSE);
}

/* ------------------------------------------------------------------ tabs */
typedef struct tab {
	char tid[64], part[48];
	GtkWidget *box, *view;           /* the view, in an event box with its own window (cut to the visible parts) */
	int x, y, w, h, z, shown, fs;
	cairo_region_t *vis;             /* NULL: nothing covers it */
	int still, still_up, still_busy; guint still_timer, still_gen;   /* (1.6.1) covered: a still picture in the desktop (still_step) */
	WebKitUserScript *fps;           /* (1.6.4 Part 17) its fingerprinting protection's script (fp_script), given again when the setting changes */
	WebKitUserScript *pws;           /* (1.6.5 Part 14) PW_JS; NULL: a private tab, or the shared sign-in is in this one (oa_tab) */
	int insp;                        /* (1.6.4 Part 6) its developer tools have been asked for (insp_op): their signals are joined */
} tab;
static GHashTable *HOVER;   /* 1.6.1: a tab's last link address sent (tab* -> char*), so only changes are sent */
static GHashTable *FINDS;   /* 1.6.1 (Part 10): a tab's find in page (tab* -> tfind*) */
static GHashTable *TABS;           /* tid -> tab */
static GHashTable *CTX;            /* part -> WebKitWebContext */
static GHashTable *WEBDIR;         /* (1.6.0 Part 22) part -> the account's encrypted folder for its websites (/persist/oracle/ID) */
static GHashTable *DLG, *PERM;     /* id -> WebKitScriptDialog / WebKitPermissionRequest */
static int NEWN, DLGN, PERMN, DARK;
static char RUFFLE_JS[16384];
static const char *PAGE_JS =
	"(()=>{const say=o=>{try{window.webkit.messageHandlers.rudolfTab.postMessage(o)}catch(e){}};"
	"const SUB={F20:'w',F21:'t',F22:'n',F23:'q'};"
	/* 1.6.1 (Part 10): Ctrl+Shift+T reopens Oracle's last closed tab */
	"addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.shiftKey&&!e.altKey&&(e.code=='KeyT'||e.code=='F21')){e.preventDefault();e.stopImmediatePropagation();say({k:'cst'})}},true);"
	"addEventListener('keydown',e=>{const c=e.ctrlKey||e.metaKey,k=SUB[e.code]&&e.ctrlKey?SUB[e.code]:e.key;let a='';"
	" if(c&&e.shiftKey&&!e.altKey&&e.code=='KeyN')a='cpn';else if(c&&!e.altKey&&!e.shiftKey&&/^[twlrn]$/i.test(k))a='c'+k.toLowerCase();else if(c&&!e.altKey&&!e.shiftKey&&e.code=='KeyU')a='cu';else if(c&&k=='q')a='none';else if(k=='F5')a='f5';"
	" else if(e.altKey&&!c&&(k=='ArrowLeft'||k=='ArrowRight'))a=k=='ArrowLeft'?'back':'fwd';else if(e.altKey&&!c&&(k=='F4'||e.code=='F20'))a='af4';"
	" else if(c&&!e.altKey&&(k=='+'||k=='='||k=='-'||k=='0'))a='z'+(k=='='?'+':k);else if(c&&k=='Tab')a=e.shiftKey?'ptab':'ntab';"
	" if(a){e.preventDefault();e.stopImmediatePropagation();if(a!='none')say({k:a})}},true);"
	"const S='embed[src*=\".swf\" i],embed[type*=\"shockwave\" i],object[data*=\".swf\" i],object[type*=\"shockwave\" i],object[classid*=\"d27cdb6e\" i],param[name=\"movie\" i][value*=\".swf\" i]';"
	/* 1.6.1 (Part 10): find in page: Ctrl+F, F3, Shift+F3, Ctrl+G and Ctrl+Shift+G open Oracle's find bar, before the page sees them */
	"addEventListener('keydown',e=>{if(!e.isTrusted)return;const c=e.ctrlKey||e.metaKey;let a='';if(c&&!e.shiftKey&&!e.altKey&&e.code=='KeyF')a='cf';else if(!c&&!e.altKey&&e.code=='F3')a=e.shiftKey?'sf3':'f3';else if(c&&!e.altKey&&e.code=='KeyG')a=e.shiftKey?'sf3':'f3';"
	" if(a){e.preventDefault();e.stopImmediatePropagation();say({k:a})}},true);"
	"addEventListener('click',e=>{if(!e.isTrusted)return;const a=e.target&&e.target.closest&&e.target.closest('a[href^=\"tel:\" i]');if(!a)return;e.preventDefault();e.stopImmediatePropagation();say({tel:String(a.getAttribute('href')).slice(4,80)})},true);"
	/* 1.6.3 (Part 35): the page's right-click menu is Oracle's; 1.6.4 (Part 25): not from here. A listener that calls
	   preventDefault() stops WebKit's own context-menu signal, and that signal's hit test is where the link, the image and
	   the selection (and the link's text) are read: on_tab_ctx below. */
	/* 1.6.1 (Part 10): F9 shows the page's article in Oracle's reader mode (and back), before the page sees it */
	/* 1.6.4 (docs/plan-1.6.4.md Part 6, item 2): F12 and Ctrl+Shift+I are Oracle's to allow or not (Inspect, inspect64.js), as the shell's */
	"addEventListener('keydown',e=>{if(!e.isTrusted)return;const c=e.ctrlKey||e.metaKey;if((e.code=='F12'&&!c&&!e.altKey&&!e.shiftKey)||(c&&e.shiftKey&&!e.altKey&&e.code=='KeyI')){e.preventDefault();e.stopImmediatePropagation();say({k:'insp'})}},true);"
	"addEventListener('keydown',e=>{if(e.isTrusted&&e.key=='F9'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();e.stopImmediatePropagation();say({k:'f9'})}},true);"
	"let done=false,mo=null;const go=()=>{if(done)return;done=true;if(mo)mo.disconnect();say({flash:location.href})};"
	"const watch=()=>{if(document.querySelector(S))return go();mo=new MutationObserver(()=>{if(document.querySelector(S))go()});"
	" mo.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['src','data','type','value']});setTimeout(()=>mo&&mo.disconnect(),60000)};"
	"if(document.documentElement)watch();else addEventListener('DOMContentLoaded',watch)})()";
static const char *DARK_ON = "(()=>{const id='rudolf-dark';let s=document.getElementById(id);if(!s){s=document.createElement('style');s.id=id;"
	"s.textContent='html{filter:invert(.9) hue-rotate(180deg)!important;background:#fff!important}img,video,picture,canvas,iframe,embed,object,svg image,[style*=\"background-image\"],[style*=\"url(\"]{filter:invert(1) hue-rotate(180deg)!important;backdrop-filter:none!important}:is(img,video,picture,canvas,iframe,embed,object,svg image,[style*=\"background-image\"],[style*=\"url(\"]) :is(img,video,picture,canvas,iframe,embed,object,svg image,[style*=\"background-image\"],[style*=\"url(\"]){filter:none!important}';"
	"(document.head||document.documentElement).appendChild(s)}"
	/* (1.6.4: as the shell's darkJS -- read with the style off, so its own white on <html> is not taken for the page's; and again at
	   load and 1.5 s later, for a page that turns its own dark theme on after it starts) */
	"const L=c=>{const m=/rgba?\\(([^)]+)\\)/.exec(c||'');if(!m)return null;const v=m[1].split(',').map(Number);if(v.length>3&&v[3]<.5)return null;return(.2126*v[0]+.7152*v[1]+.0722*v[2])/255};"
	"const chk=()=>{try{if(!s.isConnected)return;const sh=s.sheet;if(sh)sh.disabled=true;let l=document.body?L(getComputedStyle(document.body).backgroundColor):null;"
	"if(l==null)l=L(getComputedStyle(document.documentElement).backgroundColor);if(sh)sh.disabled=false;if(l!=null&&l<.4)s.remove()}catch(e){}};"
	"if(document.readyState=='loading')document.addEventListener('DOMContentLoaded',chk,{once:true});else chk();"
	"const late=()=>{chk();setTimeout(chk,1500)};if(document.readyState!='complete')addEventListener('load',late,{once:true});else late()})()";
static const char *DARK_OFF = "(()=>{const s=document.getElementById('rudolf-dark');if(s)s.remove()})()";

static void tabev(tab *t, const char *ev, const char *extra)
{
	GString *m = g_string_new("{\"rudolfShell\":\"tabev\",\"tid\":"); json_str(m, t->tid);
	g_string_append(m, ",\"ev\":"); json_str(m, ev);
	if (extra && *extra) { g_string_append_c(m, ','); g_string_append(m, extra); }
	g_string_append_c(m, '}'); to_desk(m);
}
/* 1.5.9 (game mode, plan 9.2): may this tab sleep? WebKit says whether it plays sound; the page whether text is typed
   into it and not sent (as the shell's BUSY_JS). The answer comes back as tabev busy {id, m, f}. */
static const char BUSY_JS[] = "JSON.stringify({m:[...document.querySelectorAll('video,audio')].some(x=>!x.paused&&!x.muted&&x.readyState>2),"
	"f:[...document.querySelectorAll('input,textarea')].some(x=>!x.disabled&&/^(text|search|email|url|tel|number|password|textarea|)$/.test(x.type||'')&&x.value&&x.value!==x.defaultValue)"
	"||[...document.querySelectorAll('[contenteditable]')].some(x=>x.isContentEditable&&(x.textContent||'').trim().length>0&&x.contains(document.activeElement))})";
typedef struct { char tid[64]; int id, audio; } busy_q;
static void busy_done(GObject *o, GAsyncResult *res, gpointer p)
{
	busy_q *q = p; GError *e = NULL; int m = q->audio, f = 1;
	JSCValue *v = webkit_web_view_evaluate_javascript_finish(WEBKIT_WEB_VIEW(o), res, &e);
	if (v && jsc_value_is_string(v)) { char *j = jsc_value_to_string(v); if (j) { if (strstr(j, "\"m\":true")) m = 1; f = !!strstr(j, "\"f\":true"); g_free(j); } }
	if (v) g_object_unref(v); if (e) g_error_free(e);
	tab *t = g_hash_table_lookup(TABS, q->tid);
	if (t) { char x[64]; snprintf(x, sizeof x, "\"id\":%d,\"m\":%s,\"f\":%s", q->id, m ? "true" : "false", f ? "true" : "false"); tabev(t, "busy", x); }
	g_free(q);
}
static void nav_state(tab *t)
{
	WebKitWebView *v = WEBKIT_WEB_VIEW(t->view); GString *e = g_string_new("\"url\":");
	json_str(e, webkit_web_view_get_uri(v)); g_string_append_printf(e, ",\"back\":%s,\"fwd\":%s", webkit_web_view_can_go_back(v) ? "true" : "false", webkit_web_view_can_go_forward(v) ? "true" : "false");
	tabev(t, "nav", e->str); g_string_free(e, TRUE);
}
static void on_download(WebKitWebContext *c, WebKitDownload *dl, gpointer d);
static gboolean on_file_chooser(WebKitWebView *v, WebKitFileChooserRequest *rq, gpointer d);
static void fch_cancel_all(void);
static WebKitWebContext *ctx_for(const char *part)
{
	WebKitWebContext *c = g_hash_table_lookup(CTX, part); if (c) return c;
	/* 1.5.9: a private window's tabs ("priv-…"): nothing on the disk, cookies and site data in memory only */
	if (!strncmp(part, "priv-", 5)) {
		c = webkit_web_context_new_ephemeral();
		webkit_web_context_set_cache_model(c, WEBKIT_CACHE_MODEL_WEB_BROWSER);
		g_signal_connect(c, "download-started", G_CALLBACK(on_download), NULL);
		g_hash_table_insert(CTX, g_strdup(part), c); return c;
	}
	/* (1.6.0 Part 22; the owner: "option 1 for ... lite") an account that keeps its websites encrypted: in its own folder, locked with
	   its home folder at sign-out (the desktop page says which: op "webdir") */
	const char *wd = WEBDIR ? g_hash_table_lookup(WEBDIR, part) : NULL;
	char *base = wd ? g_build_filename(wd, "webkit", NULL) : g_build_filename(g_get_home_dir(), ".rudolf-webkit", "web", part, NULL), *data = g_build_filename(base, "data", NULL), *cache = g_build_filename(base, "cache", NULL);
	WebKitWebsiteDataManager *m = webkit_website_data_manager_new("base-data-directory", data, "base-cache-directory", cache, NULL);
	c = webkit_web_context_new_with_website_data_manager(m);
	webkit_web_context_set_cache_model(c, WEBKIT_CACHE_MODEL_WEB_BROWSER);
	webkit_cookie_manager_set_persistent_storage(webkit_web_context_get_cookie_manager(c), g_build_filename(data, "cookies.sqlite", NULL), WEBKIT_COOKIE_PERSISTENT_STORAGE_SQLITE);
	g_signal_connect(c, "download-started", G_CALLBACK(on_download), NULL);
	g_hash_table_insert(CTX, g_strdup(part), c);
	g_free(base); g_free(data); g_free(cache); return c;
}
static void tab_free(gpointer p)
{
	tab *t = p; if (t->vis) cairo_region_destroy(t->vis);
	if (t->still_timer) g_source_remove(t->still_timer);   /* (1.6.1) */
	if (HOVER) g_hash_table_remove(HOVER, t);   /* (1.6.1) */
	if (FINDS) g_hash_table_remove(FINDS, t);   /* (1.6.1: find in page) */
	if (t->fps) webkit_user_script_unref(t->fps);   /* (1.6.4 Part 17) */
	if (t->pws) webkit_user_script_unref(t->pws);
	if (t->insp && t->view) webkit_web_inspector_close(webkit_web_view_get_inspector(WEBKIT_WEB_VIEW(t->view)));   /* (1.6.4 Part 6: its tools go with it) */
	if (t->box) gtk_widget_destroy(t->box); g_free(t);
}
static void tabs_order(void)
{
	/* the overlay draws its children in order: lower z first */
	GList *l = g_hash_table_get_values(TABS); int n = g_list_length(l); tab **a = g_new(tab *, n); int i = 0;
	for (GList *x = l; x; x = x->next) a[i++] = x->data;
#define ZK(t) ((t)->fs ? 0x7fffffff : (t)->z)
	for (int p = 0; p < n; p++) for (int q = p + 1; q < n; q++) if (ZK(a[q]) < ZK(a[p])) { tab *s = a[p]; a[p] = a[q]; a[q] = s; }
	for (i = 0; i < n; i++) gtk_overlay_reorder_overlay(GTK_OVERLAY(overlay), a[i]->box, i);
	g_free(a); g_list_free(l);
}
static void shape(tab *t)
{
	GdkWindow *gw = gtk_widget_get_window(t->box); if (!gw || !gtk_widget_get_has_window(t->box)) return;
	gdk_window_shape_combine_region(gw, t->fs ? NULL : t->vis, 0, 0);
	gdk_window_input_shape_combine_region(gw, t->fs ? NULL : t->vis, 0, 0);
}
/* 1.6.1 (docs/plan-1.6.1.md Part 3, from 1.5.8): the desktop's menus and windows over Oracle's tabs. A WebKit page cannot be cut
   on the screen in GTK 3 (its window's shape, a clip of its drawing, a native window: the page stayed on top in every drawing
   mode, the Lite engine check of 2026-11-12, branch litetabs), so menus and windows went behind tab pages. Now, while anything
   of the desktop covers part of a tab, the desktop shows a still picture of the page in the tab's place ('still' {img}, a JPEG;
   tabs26.js), under its menus and windows, and the live page is moved out of sight (moved, not hidden: it stays a visible
   page for WebKit, so its scripts, videos and the next picture go on); the picture is taken again every 2 s while covered.
   Uncovered ('still' {img: null}), the live page is back where it was. Taken out of sight only once the picture is sent. */
static void still_send(tab *t, cairo_surface_t *sf)
{
	GString *x = g_string_new("\"img\":");
	GdkPixbuf *pb = sf ? gdk_pixbuf_get_from_surface(sf, 0, 0, cairo_image_surface_get_width(sf), cairo_image_surface_get_height(sf)) : NULL;
	gchar *buf = NULL; gsize len = 0;
	if (pb && gdk_pixbuf_save_to_buffer(pb, &buf, &len, "jpeg", NULL, "quality", "80", NULL)) {
		gchar *b = g_base64_encode((guchar *)buf, len); g_string_append(x, "\"data:image/jpeg;base64,"); g_string_append(x, b); g_string_append_c(x, '"'); g_free(b);
	} else g_string_append(x, "null");
	g_free(buf); if (pb) g_object_unref(pb);
	tabev(t, "still", x->str); g_string_free(x, TRUE);
}
static void apply_place(tab *t);
typedef struct { char tid[64]; guint gen; } still_q;
static void still_ready(GObject *o, GAsyncResult *res, gpointer d)
{
	still_q *q = d; tab *t = g_hash_table_lookup(TABS, q->tid); GError *err = NULL;
	cairo_surface_t *sf = webkit_web_view_get_snapshot_finish(WEBKIT_WEB_VIEW(o), res, &err); if (err) g_error_free(err);
	if (t && t->view == GTK_WIDGET(o)) t->still_busy = 0;
	if (t && t->view == GTK_WIDGET(o) && t->still && t->still_gen == q->gen && sf) {
		still_send(t, sf);
		if (!t->still_up) { t->still_up = 1; apply_place(t); }
	}
	if (sf) cairo_surface_destroy(sf); g_free(q);
}
static void still_take(tab *t)
{
	if (t->still_busy) return; t->still_busy = 1;
	still_q *q = g_new0(still_q, 1); snprintf(q->tid, sizeof q->tid, "%s", t->tid); q->gen = t->still_gen;
	webkit_web_view_get_snapshot(WEBKIT_WEB_VIEW(t->view), WEBKIT_SNAPSHOT_REGION_VISIBLE, WEBKIT_SNAPSHOT_OPTIONS_NONE, NULL, still_ready, q);
}
static gboolean still_again(gpointer d) { tab *t = d; if (!t->still) { t->still_timer = 0; return G_SOURCE_REMOVE; } still_take(t); return G_SOURCE_CONTINUE; }
static void still_end(tab *t)
{
	if (!t->still) return;
	t->still = t->still_up = 0; t->still_gen++;
	if (t->still_timer) { g_source_remove(t->still_timer); t->still_timer = 0; }
	tabev(t, "still", "\"img\":null");
}
/* after each place: 1 when the tab is covered and its picture is up (the live page is then out of sight) */
static int still_step(tab *t)
{
	if (!t->vis || t->fs || !t->shown) { still_end(t); return 0; }
	if (!t->still) { t->still = 1; t->still_up = 0; t->still_gen++; still_take(t); if (!t->still_timer) t->still_timer = g_timeout_add(2000, still_again, t); }
	if (!t->still_up) return 0;
	int W = gtk_widget_get_allocated_width(overlay);
	gtk_widget_set_margin_start(t->box, (W > 0 ? W : 4000) + 64); gtk_widget_set_margin_top(t->box, t->y);
	gtk_widget_set_size_request(t->box, t->w, t->h); gtk_widget_show(t->box);
	GdkWindow *gw = gtk_widget_get_window(t->box); if (gw && gtk_widget_get_has_window(t->box)) { gdk_window_shape_combine_region(gw, NULL, 0, 0); gdk_window_input_shape_combine_region(gw, NULL, 0, 0); }
	return 1;
}
static void apply_place(tab *t)
{
	if (t->fs) {
		still_end(t);
		int W = gtk_widget_get_allocated_width(overlay), H = gtk_widget_get_allocated_height(overlay);
		gtk_widget_set_margin_start(t->box, 0); gtk_widget_set_margin_top(t->box, 0); gtk_widget_set_size_request(t->box, W, H);
		gtk_widget_show(t->box); shape(t); tabs_order(); return;
	}
	if (!t->shown) { still_end(t); gtk_widget_hide(t->box); return; }
	if (still_step(t)) return;
	gtk_widget_set_margin_start(t->box, t->x); gtk_widget_set_margin_top(t->box, t->y);
	gtk_widget_set_size_request(t->box, t->w, t->h);
	gtk_widget_show(t->box); shape(t); tabs_order();
}
static void on_box_realize(GtkWidget *w, gpointer d) { (void)w; shape(d); }
static void on_box_size(GtkWidget *w, GdkRectangle *r, gpointer d) { (void)w; (void)r; shape(d); }

/* signals of a tab's view */
static gboolean on_tab_load_failed(WebKitWebView *v, WebKitLoadEvent e, gchar *u, GError *err, gpointer d)
{
	(void)v; (void)e; tab *t = d;
	if (g_error_matches(err, WEBKIT_NETWORK_ERROR, WEBKIT_NETWORK_ERROR_CANCELLED) || g_error_matches(err, WEBKIT_POLICY_ERROR, WEBKIT_POLICY_ERROR_FRAME_LOAD_INTERRUPTED_BY_POLICY_CHANGE)) return FALSE;
	/* 1.6.0: a page sent to a scheme no browser opens (claude://... after signing in on the site, appstream://...): said as
	   Chromium says it, so the desktop gives it to the Linux app that opens it (links60.js) on Lite as on Standard */
	char *sch = u ? g_uri_parse_scheme(u) : NULL;
	int other = 0; static const char *const WEB[] = {"http", "https", "about", "data", "blob", "file", NULL};
	if (sch) { other = 1; for (int i = 0; WEB[i]; i++) if (!g_ascii_strcasecmp(sch, WEB[i])) other = 0; }
	g_free(sch);
	GString *x = g_string_new("\"loading\":false,\"error\":"); json_str(x, other ? "net::ERR_UNKNOWN_URL_SCHEME" : err ? err->message : ""); g_string_append(x, ",\"url\":"); json_str(x, u);
	tabev(t, "load", x->str); g_string_free(x, TRUE); return other;   /* (the page stays, as in Chromium: no error page) */
}
static void oa_tab(tab *t, WebKitWebView *v);   /* (1.6.5 Part 14, below) */
static void on_tab_load(WebKitWebView *v, WebKitLoadEvent e, gpointer d)
{
	tab *t = d; if (e != WEBKIT_LOAD_FINISHED) oa_tab(t, v);
	if (e == WEBKIT_LOAD_STARTED) tabev(t, "load", "\"loading\":true");
	else if (e == WEBKIT_LOAD_COMMITTED) { nav_state(t); if (DARK) webkit_web_view_run_javascript(v, DARK_ON, NULL, NULL, NULL); }
	else if (e == WEBKIT_LOAD_FINISHED) { tabev(t, "load", "\"loading\":false"); nav_state(t); }
}
/* (1.6.4 Part 6) a tab's developer tools' window names the page they show (insp_window) */
static void insp_title(WebKitWebView *v)
{
	GtkWidget *w = g_object_get_data(G_OBJECT(v), "rudolf-insp"); if (!w) return;
	const char *u = webkit_web_view_get_uri(v); char *c = g_utf8_substring(u ? u : "", 0, 300), *ti = g_strdup_printf("Web Inspector \u2014 %s", c);
	gtk_window_set_title(GTK_WINDOW(w), ti); g_free(ti); g_free(c);
}
static void on_tab_uri(GObject *o, GParamSpec *p, gpointer d) { (void)p; nav_state(d); insp_title(WEBKIT_WEB_VIEW(o)); }
static void on_tab_title(GObject *o, GParamSpec *p, gpointer d)
{
	(void)p; GString *x = g_string_new("\"title\":"); const char *ti = webkit_web_view_get_title(WEBKIT_WEB_VIEW(o));
	char *c = g_utf8_substring(ti ? ti : "", 0, 300); json_str(x, c); g_free(c); tabev(d, "title", x->str); g_string_free(x, TRUE);
}
static void on_tab_close(WebKitWebView *v, gpointer d) { (void)v; tabev(d, "close", NULL); }
static void on_tab_gone(WebKitWebView *v, WebKitWebProcessTerminationReason r, gpointer d)
{
	(void)v; tabev(d, "gone", r == WEBKIT_WEB_PROCESS_EXCEEDED_MEMORY_LIMIT ? "\"why\":\"oom\"" : "\"why\":\"crashed\"");
}
static gboolean on_tab_focus(GtkWidget *w, GdkEvent *e, gpointer d) { (void)w; (void)e; tabev(d, "focus", NULL); return FALSE; }
static gboolean on_tab_dialog(WebKitWebView *v, WebKitScriptDialog *dl, gpointer d)
{
	(void)v; int did = ++DLGN; webkit_script_dialog_ref(dl); g_hash_table_insert(DLG, GINT_TO_POINTER(did), dl);
	WebKitScriptDialogType ty = webkit_script_dialog_get_dialog_type(dl);
	const char *kind = ty == WEBKIT_SCRIPT_DIALOG_ALERT ? "alert" : ty == WEBKIT_SCRIPT_DIALOG_PROMPT ? "prompt" : "confirm";
	GString *x = g_string_new(""); g_string_append_printf(x, "\"did\":%d,\"kind\":", did); json_str(x, kind);
	char *msg = g_utf8_substring(webkit_script_dialog_get_message(dl) ? webkit_script_dialog_get_message(dl) : "", 0, 2000);
	g_string_append(x, ",\"text\":"); json_str(x, ty == WEBKIT_SCRIPT_DIALOG_BEFORE_UNLOAD_CONFIRM ? "Leave this page? Changes you made may not be saved." : msg); g_free(msg);
	g_string_append(x, ",\"def\":"); json_str(x, ty == WEBKIT_SCRIPT_DIALOG_PROMPT ? webkit_script_dialog_prompt_get_default_text(dl) : "");
	tabev(d, "dialog", x->str); g_string_free(x, TRUE);
	return TRUE;   /* answered later (op 'dialog') */
}
/* 1.5.9 (docs/plan-1.5.9.md 7.1): video calls in Oracle's Lite tabs: WebRTC (WebKitGTK's own setting, off by default;
   GStreamer's webrtcbin, nice, DTLS, SRTP and SCTP plug-ins: addwebkit.sh). Set only when this WebKitGTK has the setting.
   RUDOLF_WEBKIT_MOCK_MEDIA=1 (the Lite engine check only): WebKit's stand-in camera and microphone. */
static void webrtc_on(WebKitSettings *s)
{
	if (g_object_class_find_property(G_OBJECT_GET_CLASS(s), "enable-webrtc")) g_object_set(s, "enable-webrtc", TRUE, NULL);
	if (getenv("RUDOLF_WEBKIT_MOCK_MEDIA") && g_object_class_find_property(G_OBJECT_GET_CLASS(s), "enable-mock-capture-devices")) g_object_set(s, "enable-mock-capture-devices", TRUE, NULL);
}
/* 1.6.3 (docs/plan-1.6.3.md Part 24, item 3): the sign-in window of a network that asks you to sign in first ("priv-signin-…",
   in memory as a private window's): its pages get nothing of this computer: no download, no file, no camera, microphone,
   location or pointer lock (shell.js signinTab, the same for Chromium) */
static int signin_tab(const tab *t) { return t && !strncmp(t->part, "priv-signin-", 12); }
static gboolean on_tab_perm(WebKitWebView *v, WebKitPermissionRequest *req, gpointer d)
{
	if (signin_tab(d)) { webkit_permission_request_deny(req); return TRUE; }
	const char *p = WEBKIT_IS_USER_MEDIA_PERMISSION_REQUEST(req) ? "media" : WEBKIT_IS_GEOLOCATION_PERMISSION_REQUEST(req) ? "geolocation" : NULL;
#ifdef WEBKIT_IS_POINTER_LOCK_PERMISSION_REQUEST
	if (WEBKIT_IS_POINTER_LOCK_PERMISSION_REQUEST(req)) { webkit_permission_request_allow(req); return TRUE; }
#endif
	if (!p) { webkit_permission_request_deny(req); return TRUE; }
	int pid = ++PERMN; g_object_ref(req); g_hash_table_insert(PERM, GINT_TO_POINTER(pid), req);
	GString *x = g_string_new(""); g_string_append_printf(x, "\"pid\":%d,\"perm\":", pid); json_str(x, p); g_string_append(x, ",\"url\":"); json_str(x, webkit_web_view_get_uri(v));
	tabev(d, "perm", x->str); g_string_free(x, TRUE); return TRUE;
}
static gboolean on_tab_fs(WebKitWebView *v, gpointer d)
{
	(void)v; tab *t = d; t->fs = 1; tabev(t, "fs", "\"on\":true"); apply_place(t); gtk_widget_grab_focus(t->view); return FALSE;
}
static gboolean on_tab_unfs(WebKitWebView *v, gpointer d)
{
	(void)v; tab *t = d; t->fs = 0; tabev(t, "fs", "\"on\":false"); apply_place(t); return FALSE;
}
static gboolean on_tab_decide(WebKitWebView *v, WebKitPolicyDecision *dec, WebKitPolicyDecisionType type, gpointer d)
{
	(void)v; tab *t = d;
	if (type == WEBKIT_POLICY_DECISION_TYPE_RESPONSE) {
		WebKitResponsePolicyDecision *r = WEBKIT_RESPONSE_POLICY_DECISION(dec);
		if (!webkit_response_policy_decision_is_mime_type_supported(r)) { if (signin_tab(t)) webkit_policy_decision_ignore(dec); else webkit_policy_decision_download(dec); return TRUE; }   /* (1.6.3: never in the sign-in window) */
		return FALSE;
	}
	WebKitNavigationAction *a = webkit_navigation_policy_decision_get_navigation_action(WEBKIT_NAVIGATION_POLICY_DECISION(dec));
	const char *u = webkit_uri_request_get_uri(webkit_navigation_action_get_request(a)); const char *why = fw_why(u);
	if (!why) return FALSE;
	webkit_policy_decision_ignore(dec);
	GString *x = g_string_new("\"url\":"); json_str(x, u); g_string_append(x, ",\"why\":"); json_str(x, why);
	g_string_append_printf(x, ",\"main\":%s", type == WEBKIT_POLICY_DECISION_TYPE_NAVIGATION_ACTION ? "true" : "false");
	tabev(t, "blocked", x->str); g_string_free(x, TRUE); return TRUE;
}
static tab *tab_new(const char *tid, const char *part, WebKitWebView *related);
static void blk_apply_tab(tab *t);   /* (1.6.1: ad and tracker blocking) */
static void on_tab_ready(WebKitWebView *v, gpointer d)
{
	tab *nt = d; WebKitWindowProperties *wp = webkit_web_view_get_window_properties(v);
	int popup = wp && !webkit_window_properties_get_toolbar_visible(wp);
	tab *opener = g_object_get_data(G_OBJECT(v), "rudolf-opener");
	GString *x = g_string_new("\"url\":"); json_str(x, webkit_web_view_get_uri(v) ? webkit_web_view_get_uri(v) : "about:blank");
	g_string_append(x, ",\"ntid\":"); json_str(x, nt->tid); g_string_append_printf(x, ",\"popup\":%s", popup ? "true" : "false");
	if (opener) tabev(opener, "newwin", x->str); g_string_free(x, TRUE);
}
static GtkWidget *on_tab_create(WebKitWebView *v, WebKitNavigationAction *a, gpointer d)
{
	tab *t = d; const char *u = webkit_uri_request_get_uri(webkit_navigation_action_get_request(a));
	if ((u && *u && !http_url(u) && strcmp(u, "about:blank")) || g_hash_table_size(TABS) >= 60) return NULL;
	char ntid[64]; snprintf(ntid, sizeof ntid, "n%d-%.40s", ++NEWN, t->tid);
	tab *nt = tab_new(ntid, t->part, v);
	g_object_set_data(G_OBJECT(nt->view), "rudolf-opener", t);
	g_signal_connect(nt->view, "ready-to-show", G_CALLBACK(on_tab_ready), nt);
	return nt->view;
}
/* 1.6.1 (the owner, 2026-11-20): where the link under the mouse goes, for Oracle's status line ("Goes To: <address>"),
   from WebKit's own hit test (every frame); "" when it leaves a link. javascript: links are not shown. */
static void on_tab_hover(WebKitWebView *v, WebKitHitTestResult *h, guint mods, gpointer d)
{
	(void)v; (void)mods; tab *t = d; const char *u = h && webkit_hit_test_result_context_is_link(h) ? webkit_hit_test_result_get_link_uri(h) : NULL;
	if (!u || !g_ascii_strncasecmp(u, "javascript:", 11)) u = "";
	if (!HOVER) HOVER = g_hash_table_new_full(NULL, NULL, NULL, g_free);
	const char *was = g_hash_table_lookup(HOVER, t); if (!strcmp(was ? was : "", u)) return;
	g_hash_table_insert(HOVER, t, g_strdup(u));
	char cut[2001]; g_strlcpy(cut, u, sizeof cut); GString *x = g_string_new("\"url\":"); json_str(x, cut); tabev(t, "hover", x->str); g_string_free(x, TRUE);
}
/* 1.6.4 (docs/plan-1.6.4.md Part 25): the page's right-click menu is Oracle's on Lite too, as in the Chromium shell's
   tabs: WebKit's hit test says what is under the pointer (the link, an image, whether a selection is not empty) and the
   link's text is read from the page. The link's address is kept only for http, https, mailto, tel and ftp (never
   javascript: or data:), at most 2,048 characters; an image's only for http and https. WebKit's own menu is never shown. */
typedef struct { char tid[64]; int x, y; char lk[2049], im[2049]; int sel; } lm_ctx;
static void lm_text_done(GObject *o, GAsyncResult *res, gpointer p)
{
	lm_ctx *q = p; GError *e = NULL; JSCValue *v = webkit_web_view_evaluate_javascript_finish(WEBKIT_WEB_VIEW(o), res, &e);
	tab *t = TABS ? g_hash_table_lookup(TABS, q->tid) : NULL;
	if (t) { char *s = v && jsc_value_is_string(v) ? jsc_value_to_string(v) : NULL;
		if (s && strlen(s) > 200) s[200] = 0;
		GString *x = g_string_new(""); g_string_append_printf(x, "\"x\":%d,\"y\":%d,\"lk\":", q->x, q->y); json_str(x, q->lk);
		g_string_append(x, ",\"lt\":"); json_str(x, s ? s : ""); g_string_append(x, ",\"im\":"); json_str(x, q->im);
		g_string_append_printf(x, ",\"sel\":%s", q->sel ? "true" : "false");
		tabev(t, "ctx", x->str); g_string_free(x, TRUE); g_free(s); }
	if (v) g_object_unref(v); if (e) g_error_free(e); g_free(q);
}
/* 1.6.5: the website was pressed: a menu of the desktop's over it closes (tabs26.js 'press') */
static gboolean on_tab_press(GtkWidget *w, GdkEventButton *e, gpointer d) { (void)w; if (e->type == GDK_BUTTON_PRESS) tabev(d, "press", ""); return FALSE; }
static gboolean on_tab_ctx(WebKitWebView *v, WebKitContextMenu *cm, GdkEvent *ev, WebKitHitTestResult *h, gpointer d)
{
	(void)cm; tab *t = d; lm_ctx *q = g_new0(lm_ctx, 1); snprintf(q->tid, sizeof q->tid, "%s", t->tid);
	if (ev && ev->type == GDK_BUTTON_PRESS) { GdkEventButton *b = (GdkEventButton *)ev; q->x = (int)b->x; q->y = (int)b->y; }
	const char *lk = h && webkit_hit_test_result_context_is_link(h) ? webkit_hit_test_result_get_link_uri(h) : NULL;
	if (lk && strlen(lk) <= 2048 && (!g_ascii_strncasecmp(lk, "http://", 7) || !g_ascii_strncasecmp(lk, "https://", 8) ||
		!g_ascii_strncasecmp(lk, "mailto:", 7) || !g_ascii_strncasecmp(lk, "tel:", 4) || !g_ascii_strncasecmp(lk, "ftp://", 6))) g_strlcpy(q->lk, lk, sizeof q->lk);
	const char *im = h && webkit_hit_test_result_context_is_image(h) ? webkit_hit_test_result_get_image_uri(h) : NULL;
	if (im && strlen(im) <= 2048 && (!g_ascii_strncasecmp(im, "http://", 7) || !g_ascii_strncasecmp(im, "https://", 8))) g_strlcpy(q->im, im, sizeof q->im);
	q->sel = h && webkit_hit_test_result_context_is_selection(h);
	/* the link's text, from the page: the first link that goes where the hit test says (no pointer arithmetic, so the
	   display's own scaling cannot make it miss) */
	GString *js = g_string_new("(()=>{const u="); json_str(js, q->lk);
	g_string_append(js, ";const a=u&&[...document.querySelectorAll('a[href],area[href]')].find(x=>x.href===u);"
		"return a?String(a.textContent||'').replace(/\\s+/g,' ').trim().slice(0,200):''})()");
	webkit_web_view_evaluate_javascript(v, js->str, -1, "rudolf", NULL, NULL, lm_text_done, q);
	g_string_free(js, TRUE);
	return TRUE;   /* WebKit's own menu is never shown */
}
/* ------------------------------------------------------------------ 1.6.3 (docs/plan-1.6.3.md Part 7, step 1): Oracle's own password manager
   As the Chromium shell's (iso/shell/shell.js PW_JS, PW_FILL), in the "rudolf" world of the tab's top frame (the page's own scripts
   cannot reach it), https: pages only, never a private window's or Guest's tab: {pwf} when a password field has the keyboard, {pws}
   with the user name and password when a sign-in is sent (WebKit's message goes to this process only: no console, no log). Told to
   the desktop (tabev pwfocus, pwsave) only for the tab's own https: origin; op pwfill fills only after the person's click in Oracle's
   bar, only while the page is still at that origin (checked here and in the page) -> tabev pwfilled {id, r}. */
static const char *PW_JS =
	"(()=>{if(window.__rudolfPw||window.top!==window||location.protocol!=='https:')return;window.__rudolfPw=1;\n"
	"const say=o=>{try{window.webkit.messageHandlers.rudolfTab.postMessage(o)}catch(e){}};\n"
	"const vis=e=>!!(e&&e.isConnected&&!e.disabled&&e.type!=='hidden'&&(e.offsetWidth||e.offsetHeight||e.getClientRects().length));\n"
	"const pws=r=>[...(r||document).querySelectorAll('input[type=password]')].filter(vis);\n"
	"const isNew=p=>/new-password/i.test(p.autocomplete||'')||pws(p.form).length>1;\n"
	"const userOf=p=>{const r=p.form||document,L=[...r.querySelectorAll('input')].filter(e=>vis(e)&&/^(text|email|tel|)$/i.test(e.type||'')&&e.value);\n"
	" const before=L.filter(e=>e.compareDocumentPosition(p)&Node.DOCUMENT_POSITION_FOLLOWING);const u=(before.length?before[before.length-1]:L[0]);return u?String(u.value).slice(0,200):''};\n"
	"let last='';\n"
	"const sent=p=>{if(!p||!p.value)return;const L=pws(p.form);const pw=(isNew(p)&&L.length>1?L.filter(x=>x.value).pop()||p:p).value;if(!pw||pw.length>500)return;\n"
	" const u=userOf(p),k=u+'\\n'+pw;if(k===last)return;last=k;say({pws:[u,pw]})};\n"
	"addEventListener('focusin',e=>{const p=e.target;if(e.isTrusted&&p&&p.tagName==='INPUT'&&p.type==='password')say({pwf:isNew(p)?2:1})},true);\n"
	"addEventListener('submit',e=>{const f=e.target;if(!f||!f.querySelectorAll)return;const L=pws(f).filter(x=>x.value);if(L.length)sent(L[L.length-1])},true);\n"
	"addEventListener('keydown',e=>{const p=e.target;if(e.isTrusted&&e.key==='Enter'&&p&&p.tagName==='INPUT'&&p.type==='password')sent(p)},true);\n"
	"addEventListener('click',e=>{if(!e.isTrusted)return;const b=e.target&&e.target.closest&&e.target.closest('button,input[type=submit],input[type=button],[role=button]');if(!b)return;\n"
	" const sub=(b.form&&(b.type==='submit'))||(!b.form&&/log ?in|sign ?in|continue|next|submit|anmelden|connexion|entrar|iniciar|accedi/i.test(b.textContent||b.value||b.getAttribute('aria-label')||''));if(!sub)return;\n"
	" const L=pws(b.form||document).filter(x=>x.value);if(L.length)sent(L[L.length-1])},true)})()";
static const char *PW_FILL_FN =
	"o=>{if(location.origin!==o.o||location.protocol!=='https:')return'origin';\n"
	"const vis=e=>!!(e&&e.isConnected&&!e.disabled&&e.type!=='hidden'&&(e.offsetWidth||e.offsetHeight||e.getClientRects().length));\n"
	"const set=(e,v)=>{const d=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');d.set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))};\n"
	"const L=[...document.querySelectorAll('input[type=password]')].filter(vis);if(!L.length)return'none';\n"
	"const a=document.activeElement,p=L.includes(a)?a:L[0],F=p.form||document;\n"
	"if(o.g){const N=[...F.querySelectorAll('input[type=password]')].filter(vis).filter(e=>e!==F.querySelector('input[autocomplete=current-password]'));N.forEach(e=>set(e,o.p));return'ok'}\n"
	"set(p,o.p);\n"
	"if(o.u){const U=[...F.querySelectorAll('input')].filter(e=>vis(e)&&/^(text|email|tel|)$/i.test(e.type||'')&&e.compareDocumentPosition(p)&Node.DOCUMENT_POSITION_FOLLOWING);const u=U[U.length-1];if(u&&!u.value)set(u,o.u)}\n"
	"return'ok'}";
static int pw_private(tab *t) { return !strncmp(t->part, "priv-", 5); }
/* 1.6.5 (docs/plan-1.6.5.md Part 14, item 1b, step 4): as the Chromium shell's oaTab: from rudolf-oauth's own address (127.0.0.1:905/begin/N) until
   the answer comes back to /signin/, or the person goes elsewhere by hand (op go), the tab's pages have no PW_JS: nothing of Rudolf OS's reads the
   password typed at the service, and none is offered to be kept */
static void oa_set(tab *t, int on)
{
	WebKitUserContentManager *u = webkit_web_view_get_user_content_manager(WEBKIT_WEB_VIEW(t->view)); if (pw_private(t) || !on == !!t->pws) return;
	if (on) { webkit_user_content_manager_remove_script(u, t->pws); webkit_user_script_unref(t->pws); t->pws = NULL; }
	else { t->pws = webkit_user_script_new_for_world(PW_JS, WEBKIT_USER_CONTENT_INJECT_TOP_FRAME, WEBKIT_USER_SCRIPT_INJECT_AT_DOCUMENT_START, "rudolf", NULL, NULL); webkit_user_content_manager_add_script(u, t->pws); }
}
static void oa_tab(tab *t, WebKitWebView *v)
{
	const char *u = webkit_web_view_get_uri(v); if (!u || (strncmp(u, "http://127.0.0.1:905/", 21) && strncmp(u, "http://localhost:905/", 21))) return;
	if (!strncmp(u + 21, "begin/", 6)) oa_set(t, 1); else if (!strncmp(u + 21, "signin/", 7)) oa_set(t, 0);
}
/* the tab's top-level origin when it is https: (https://host[:port], as WebKit gives it: the host in lower case) */
static int pw_origin(tab *t, char *out, size_t n)
{
	const char *u = webkit_web_view_get_uri(WEBKIT_WEB_VIEW(t->view)); *out = 0;
	if (!u || strncmp(u, "https://", 8)) return 0;
	size_t l = strcspn(u + 8, "/?#"); if (!l || l + 9 > n || memchr(u + 8, '@', l)) return 0;
	snprintf(out, n, "https://%.*s", (int)l, u + 8);
	for (char *c = out + 8; *c; c++) if (!(g_ascii_islower(*c) || g_ascii_isdigit(*c) || *c == '.' || *c == '-' || *c == ':')) { *out = 0; return 0; }
	return 1;
}
/* a message of PW_JS: 1 when it was one */
static int pw_msg(tab *t, JSCValue *o)
{
	int f = jsc_value_object_has_property(o, "pwf"), s = jsc_value_object_has_property(o, "pws"); if (!f && !s) return 0;
	char origin[300]; if (!t->pws || !pw_origin(t, origin, sizeof origin)) return 1;
	if (f) { GString *x = g_string_new("\"origin\":"); json_str(x, origin); g_string_append(x, (int)jnum(o, "pwf", 1) == 2 ? ",\"newpw\":true" : ",\"newpw\":false"); tabev(t, "pwfocus", x->str); g_string_free(x, TRUE); return 1; }
	JSCValue *a = jsc_value_object_get_property(o, "pws"); if (!a || !jsc_value_is_array(a)) { if (a) g_object_unref(a); return 1; }
	JSCValue *u = jsc_value_object_get_property_at_index(a, 0), *p = jsc_value_object_get_property_at_index(a, 1);
	char *us = u && jsc_value_is_string(u) ? jsc_value_to_string(u) : NULL, *ps = p && jsc_value_is_string(p) ? jsc_value_to_string(p) : NULL;
	if (us && ps && *ps && strlen(ps) <= 500 && strlen(us) <= 200) {
		GString *x = g_string_new("\"origin\":"); json_str(x, origin); g_string_append(x, ",\"user\":"); json_str(x, us); g_string_append(x, ",\"pw\":"); json_str(x, ps);
		tabev(t, "pwsave", x->str); explicit_bzero(x->str, x->len); g_string_free(x, TRUE); }
	if (ps) { explicit_bzero(ps, strlen(ps)); g_free(ps); } g_free(us);
	if (u) g_object_unref(u); if (p) g_object_unref(p); g_object_unref(a); return 1;
}
typedef struct { char tid[64]; int id; } pwq;
static void pw_fill_done(GObject *o, GAsyncResult *res, gpointer d)
{
	pwq *q = d; GError *e = NULL; JSCValue *v = webkit_web_view_evaluate_javascript_finish(WEBKIT_WEB_VIEW(o), res, &e);
	tab *t = TABS ? g_hash_table_lookup(TABS, q->tid) : NULL; char *r = v && jsc_value_is_string(v) ? jsc_value_to_string(v) : NULL;
	if (t) { char x[96]; snprintf(x, sizeof x, "\"id\":%d,\"r\":\"%s\"", q->id, r && !strcmp(r, "ok") ? "ok" : r && !strcmp(r, "origin") ? "origin" : "none"); tabev(t, "pwfilled", x); }
	g_free(r); if (v) g_object_unref(v); if (e) g_error_free(e); g_free(q);
}
static int tab_pw_op(tab *t, const char *op, JSCValue *m)
{
	if (strcmp(op, "pwfill")) return 0;
	int id = (int)jnum(m, "id", 0); char origin[300], x[96];
	char *o = jstr(m, "origin"), *u = jstr(m, "user"), *p = jstr(m, "pw");
	if (pw_private(t) || !pw_origin(t, origin, sizeof origin) || !o || strcmp(o, origin) || !p || !*p || strlen(p) > 500) {
		snprintf(x, sizeof x, "\"id\":%d,\"r\":\"origin\"", id); tabev(t, "pwfilled", x); }
	else {
		GString *c = g_string_new("("); g_string_append(c, PW_FILL_FN); g_string_append(c, ")({o:"); json_str(c, origin); g_string_append(c, ",u:");
		json_str(c, u && strlen(u) <= 200 ? u : ""); g_string_append(c, ",p:"); json_str(c, p); JSCValue *g = jsc_value_object_get_property(m, "gen"); g_string_append(c, g && jsc_value_to_boolean(g) ? ",g:true})" : ",g:false})"); if (g) g_object_unref(g);
		pwq *q = g_new0(pwq, 1); snprintf(q->tid, sizeof q->tid, "%s", t->tid); q->id = id;
		webkit_web_view_evaluate_javascript(WEBKIT_WEB_VIEW(t->view), c->str, -1, "rudolf", NULL, NULL, pw_fill_done, q);
		explicit_bzero(c->str, c->len); g_string_free(c, TRUE); }
	if (p) { explicit_bzero(p, strlen(p)); g_free(p); } g_free(o); g_free(u); return 1;
}
/* the page's own scripts (an isolated world): shortcuts, Flash content */
static void on_tab_msg(WebKitUserContentManager *m, WebKitJavascriptResult *r, gpointer d)
{
	(void)m; tab *t = d; JSCValue *o = webkit_javascript_result_get_js_value(r); if (!jsc_value_is_object(o)) return;
	if (pw_msg(t, o)) return;   /* (1.6.3: Oracle's passwords) */
	if (jsc_value_object_has_property(o, "blk")) { char x[32]; snprintf(x, sizeof x, "\"n\":%d", (int)jnum(o, "blk", 0)); tabev(t, "adblock", x); return; }   /* (1.6.1: ads and trackers blocked) */
	if (jsc_value_object_has_property(o, "notice")) { char x[32]; snprintf(x, sizeof x, "\"id\":%d", (int)jnum(o, "notice", 0)); tabev(t, "notice", x); return; }   /* 1.5.9 */
	/* 1.5.9 (plan 7.3): a phone number clicked (tel:): the desktop asks how to call it */
	{ char *tl = jstr(o, "tel"); if (tl) { GString *x = g_string_new("\"num\":"); if (strlen(tl) > 80) tl[80] = 0; json_str(x, tl); tabev(t, "tel", x->str); g_string_free(x, TRUE); g_free(tl); return; } }
	char *k = jstr(o, "k"), *fl = jstr(o, "flash");
	if (k) { GString *x = g_string_new("\"k\":"); k[strcspn(k, "\n")] = 0; if (strlen(k) > 8) k[8] = 0; json_str(x, k); tabev(t, "keys", x->str); g_string_free(x, TRUE); }
	else if (fl && RUFFLE_JS[0]) { webkit_web_view_run_javascript(WEBKIT_WEB_VIEW(t->view), RUFFLE_JS, NULL, NULL, NULL); tabev(t, "flash", NULL); }
	g_free(k); g_free(fl);
}
/* ------------------------------------------------------------------ 1.6.1 (docs/plan-1.6.1.md Part 10): reader mode
   As the Chromium shell (iso/shell/shell.js READABLE_JS, READHTML_JS): when a page has loaded, whether it holds an article ->
   tabev readable {on}; op readhtml {id}: the page's HTML as it is now (at most 4 MB), its address and title -> tabev readhtml, which
   the desktop reads with Readability in an inert copy (desktop/orareader61.js). Run in the page's isolated world ("rudolf"). */
static const char READABLE_JS[] = "(()=>{try{const U=/-ad-|ai2html|banner|breadcrumbs|combx|comment|community|cover-wrap|disqus|extra|footer|gdpr|header|legends|menu|related|remark|replies|rss|shoutbox|sidebar|skyscraper|social|sponsor|supplemental|ad-break|agegate|pagination|pager|popup|yom-remote/i,C=/and|article|body|column|content|main|shadow/i;"
	"const L=new Set(document.querySelectorAll('p,pre,article'));document.querySelectorAll('div > br').forEach(b=>L.add(b.parentNode));let sc=0;"
	"for(const n of L){if(n.checkVisibility&&!n.checkVisibility({visibilityProperty:true}))continue;const m=(n.getAttribute('class')||'')+' '+(n.id||'');if(U.test(m)&&!C.test(m))continue;if(n.matches('li p'))continue;"
	"const l=(n.textContent||'').trim().length;if(l<140)continue;sc+=Math.sqrt(l-140);if(sc>20)return true}}catch(e){}return false})()";
static const char READHTML_JS[] = "JSON.stringify({u:location.href,t:document.title,h:(document.documentElement?document.documentElement.outerHTML:'').slice(0,4000000)})";
/* 1.6.3 (docs/plan-1.6.3.md Part 35): View page source, as the Chromium shell's VS_JS: the page's HTML as the server sends
   it again, asked from inside the tab's own page (its cookies, its proxy, its HTTP cache). A plain GET, never the form's
   POST again: a page that answers only to a POST refuses, and the desktop says it cannot be fetched again. At most 10 MB. */
static const char VS_JS[] =
	"(async()=>{try{const r=await fetch(location.href,{credentials:'include',cache:'default',redirect:'follow'});"
	"if(!r.ok)return JSON.stringify({ok:false,status:r.status});"
	"const ct=String(r.headers.get('content-type')||'').toLowerCase();"
	"if(ct&&!/html|xml|text\\/plain/.test(ct))return JSON.stringify({ok:false,why:'type',status:r.status});"
	"let s=await r.text();const cut=s.length>10485760;if(cut)s=s.slice(0,10485760);"
	"return JSON.stringify({ok:true,u:r.url||location.href,text:s,cut})}catch(e){return JSON.stringify({ok:false,why:String(e&&e.message||e).slice(0,120)})}})()";
typedef struct { char tid[64]; int id; } trd;
static void rd_readable_done(GObject *o, GAsyncResult *res, gpointer p)
{
	trd *q = p; GError *e = NULL; JSCValue *v = webkit_web_view_evaluate_javascript_finish(WEBKIT_WEB_VIEW(o), res, &e);
	tab *t = TABS ? g_hash_table_lookup(TABS, q->tid) : NULL;
	if (v && t) tabev(t, "readable", jsc_value_is_boolean(v) && jsc_value_to_boolean(v) ? "\"on\":true" : "\"on\":false");
	if (v) g_object_unref(v); if (e) g_error_free(e); g_free(q);
}
static void on_tab_rdload(WebKitWebView *v, WebKitLoadEvent ev, gpointer d)
{
	tab *t = d; if (ev != WEBKIT_LOAD_FINISHED || !http_url(webkit_web_view_get_uri(v))) return;
	trd *q = g_new0(trd, 1); snprintf(q->tid, sizeof q->tid, "%s", t->tid);
	webkit_web_view_evaluate_javascript(v, READABLE_JS, -1, "rudolf", NULL, NULL, rd_readable_done, q);
}
static void rd_html_done(GObject *o, GAsyncResult *res, gpointer p)
{
	trd *q = p; GError *e = NULL; JSCValue *v = webkit_web_view_evaluate_javascript_finish(WEBKIT_WEB_VIEW(o), res, &e);
	tab *t = TABS ? g_hash_table_lookup(TABS, q->tid) : NULL;
	if (t) { GString *x = g_string_new(""); g_string_append_printf(x, "\"id\":%d,", q->id);
		JSCValue *j = NULL; char *s = v && jsc_value_is_string(v) ? jsc_value_to_string(v) : NULL;
		if (s) { JSCContext *cx = jsc_value_get_context(v); j = jsc_value_new_from_json(cx, s); }
		char *h = j ? jstr(j, "h") : NULL, *u = j ? jstr(j, "u") : NULL, *ti = j ? jstr(j, "t") : NULL;
		if (ti && strlen(ti) > 300) ti[300] = 0;
		g_string_append(x, "\"html\":"); json_str(x, h ? h : ""); g_string_append(x, ",\"url\":"); json_str(x, u ? u : ""); g_string_append(x, ",\"title\":"); json_str(x, ti ? ti : "");
		tabev(t, "readhtml", x->str); g_string_free(x, TRUE); g_free(h); g_free(u); g_free(ti); g_free(s); if (j) g_object_unref(j); }
	if (v) g_object_unref(v); if (e) g_error_free(e); g_free(q);
}
/* (1.6.3 Part 35) the source's answer: {ok, text, cut, status, why}, as the Chromium shell's tabev source */
static void rd_source_done(GObject *o, GAsyncResult *res, gpointer p)
{
	trd *q = p; GError *e = NULL; JSCValue *v = webkit_web_view_evaluate_javascript_finish(WEBKIT_WEB_VIEW(o), res, &e);
	tab *t = TABS ? g_hash_table_lookup(TABS, q->tid) : NULL;
	if (t) {
		GString *x = g_string_new(""); g_string_append_printf(x, "\"id\":%d,", q->id);
		JSCValue *j = NULL; char *s = v && jsc_value_is_string(v) ? jsc_value_to_string(v) : NULL;
		if (s) { JSCContext *cx = jsc_value_get_context(v); j = jsc_value_new_from_json(cx, s); }
		g_string_append(x, "\"ok\":"); g_string_append(x, j && jbool(j, "ok") ? "true" : "false");
		char *h = j ? jstr(j, "text") : NULL; if (h) { g_string_append(x, ",\"text\":"); json_str(x, h); g_free(h); }
		if (j && jbool(j, "cut")) g_string_append(x, ",\"cut\":true");
		int st = j ? (int)jnum(j, "status", 0) : 0; if (st) g_string_append_printf(x, ",\"status\":%d", st);
		char *wy = j ? jstr(j, "why") : NULL; if (wy) { if (strlen(wy) > 120) wy[120] = 0; g_string_append(x, ",\"why\":"); json_str(x, wy); g_free(wy); }
		tabev(t, "source", x->str); g_string_free(x, TRUE); g_free(s); if (j) g_object_unref(j);
	}
	if (v) g_object_unref(v); if (e) g_error_free(e); g_free(q);
}
/* 1.6.4 (docs/plan-1.6.4.md Part 25): the page's selected text, for its menu (Copy, Search the web for "…"): at most 200
   characters, as the Chromium shell's op seltext */
static const char SEL_JS[] = "String((getSelection() && getSelection().toString()) || \"\")";
static void rd_sel_done(GObject *o, GAsyncResult *res, gpointer p)
{
	trd *q = p; GError *e = NULL; JSCValue *v = webkit_web_view_evaluate_javascript_finish(WEBKIT_WEB_VIEW(o), res, &e);
	tab *t = TABS ? g_hash_table_lookup(TABS, q->tid) : NULL;
	if (t) { char *s = v && jsc_value_is_string(v) ? jsc_value_to_string(v) : NULL;
		if (s && strlen(s) > 200) s[200] = 0;
		GString *x = g_string_new(""); g_string_append_printf(x, "\"id\":%d,\"text\":", q->id); json_str(x, s ? s : "");
		tabev(t, "sel", x->str); g_string_free(x, TRUE); g_free(s); }
	if (v) g_object_unref(v); if (e) g_error_free(e); g_free(q);
}
/* ------------------------------------------------------------------ 1.6.4 (docs/plan-1.6.4.md Part 6, item 2): Inspect
   Settings › Developer › "Developer tools for websites" (desktop/inspect64.js: the page asks only while it is on, never for Guest or a
   Tor window): op inspect {tid, id} opens WebKit's own Web Inspector for that one tab, in a window of its own. The tab is the desktop's
   own name for it (tid): no page can ask, since only the desktop page has rudolfShell's handler. Developer extras are turned on for
   that tab's view alone, only now, and off again when its tools close; the desktop's own page (main()) and every other view keep them
   off. Never Guest's tabs ("priv-g…", "priv-priv-g…") or a network's sign-in window ("priv-signin-…"), and only for a web page.
   Lite has no Tor window of its own (a Tor window is Rudolf's Chromium on every engine, whose shell refuses), nor the encrypted
   setting's separate windows: an account's encrypted websites are this process's tabs (op webdir), as Standard's in the page are,
   and its tools load what they show through that tab's own context. Answer: tabev inspect {id, ok, why}, as the Chromium shell's. */
static void insp_closed(WebKitWebInspector *in, gpointer v)
{
	(void)in; g_object_set(webkit_web_view_get_settings(WEBKIT_WEB_VIEW(v)), "enable-developer-extras", FALSE, NULL);
	GtkWidget *w = g_object_steal_data(G_OBJECT(v), "rudolf-insp"); if (w) gtk_widget_destroy(w);
}
/* in a window of its own, never laid inside the tab (a shaped piece of the desktop's window): WebKit lays it there first when it
   thinks it fits, and it is taken out at once, before anything is drawn (a high idle runs before GTK's redraw) */
static gboolean insp_detach(gpointer in) { if (webkit_web_inspector_is_attached(in)) webkit_web_inspector_detach(in); return G_SOURCE_REMOVE; }
static gboolean insp_attach(WebKitWebInspector *in, gpointer v)
{
	(void)v; g_idle_add_full(G_PRIORITY_HIGH_IDLE, insp_detach, g_object_ref(in), g_object_unref);
	return FALSE;
}
static gboolean insp_delete(GtkWidget *w, GdkEvent *e, gpointer in) { (void)w; (void)e; webkit_web_inspector_close(in); return TRUE; }
/* its window: named for the tab's page ("Web Inspector — ADDRESS", insp_title), closed with the tools (insp_closed) or its tab */
static gboolean insp_window(WebKitWebInspector *in, gpointer v)
{
	GtkWidget *w = g_object_get_data(G_OBJECT(v), "rudolf-insp");
	if (!w) {
		w = gtk_window_new(GTK_WINDOW_TOPLEVEL); gtk_window_set_role(GTK_WINDOW(w), "rudolf-inspector");
		gtk_window_set_default_size(GTK_WINDOW(w), 1000, 640);
		gtk_container_add(GTK_CONTAINER(w), GTK_WIDGET(webkit_web_inspector_get_web_view(in)));
		g_signal_connect_object(w, "delete-event", G_CALLBACK(insp_delete), in, 0);
		g_object_set_data(G_OBJECT(v), "rudolf-insp", w); insp_title(WEBKIT_WEB_VIEW(v));
	}
	gtk_widget_show_all(w); gtk_window_present(GTK_WINDOW(w)); return TRUE;
}
static gboolean insp_front(WebKitWebInspector *in, gpointer v)
{
	(void)in; GtkWidget *w = g_object_get_data(G_OBJECT(v), "rudolf-insp"); if (!w) return FALSE;
	gtk_window_present(GTK_WINDOW(w)); return TRUE;
}
static int insp_op(tab *t, const char *op, JSCValue *m)
{
	if (strcmp(op, "inspect")) return 0;
	int id = (int)jnum(m, "id", 0); const char *why = NULL, *u = webkit_web_view_get_uri(WEBKIT_WEB_VIEW(t->view));
	if (!strncmp(t->part, "priv-g", 6) || !strncmp(t->part, "priv-priv-g", 11) || signin_tab(t)) why = "refused";
	else if (!http_url(u)) why = "page";
	if (!why) {
		WebKitWebInspector *in = webkit_web_view_get_inspector(WEBKIT_WEB_VIEW(t->view));
		if (!t->insp) { t->insp = 1;
			g_signal_connect_object(in, "closed", G_CALLBACK(insp_closed), t->view, 0);
			g_signal_connect_object(in, "attach", G_CALLBACK(insp_attach), t->view, 0);
			g_signal_connect_object(in, "open-window", G_CALLBACK(insp_window), t->view, 0);
			g_signal_connect_object(in, "bring-to-front", G_CALLBACK(insp_front), t->view, 0); }
		g_object_set(webkit_web_view_get_settings(WEBKIT_WEB_VIEW(t->view)), "enable-developer-extras", TRUE, NULL);
		webkit_web_inspector_show(in);
		if (webkit_web_inspector_is_attached(in)) webkit_web_inspector_detach(in);
		fprintf(stderr, "rudolf-webkit: developer tools for tab %s\n", t->tid);
	}
	char x[80]; snprintf(x, sizeof x, "\"id\":%d,\"ok\":%s,\"why\":\"%s\"", id, why ? "false" : "true", why ? why : "");
	tabev(t, "inspect", x); return 1;
}
static int tab_reader_op(tab *t, const char *op, JSCValue *m)
{
	if (!strcmp(op, "source")) {   /* (1.6.3 Part 35: View page source, in the tab's own session) */
		trd *q = g_new0(trd, 1); snprintf(q->tid, sizeof q->tid, "%s", t->tid); q->id = (int)jnum(m, "id", 0);
		webkit_web_view_evaluate_javascript(WEBKIT_WEB_VIEW(t->view), VS_JS, -1, "rudolf", NULL, NULL, rd_source_done, q);
		return 1;
	}
	if (!strcmp(op, "seltext")) {   /* (1.6.4 Part 25: the page's selected text) */
		trd *q = g_new0(trd, 1); snprintf(q->tid, sizeof q->tid, "%s", t->tid); q->id = (int)jnum(m, "id", 0);
		webkit_web_view_evaluate_javascript(WEBKIT_WEB_VIEW(t->view), SEL_JS, -1, "rudolf", NULL, NULL, rd_sel_done, q);
		return 1;
	}
	if (strcmp(op, "readhtml")) return 0;
	trd *q = g_new0(trd, 1); snprintf(q->tid, sizeof q->tid, "%s", t->tid); q->id = (int)jnum(m, "id", 0);
	webkit_web_view_evaluate_javascript(WEBKIT_WEB_VIEW(t->view), READHTML_JS, -1, "rudolf", NULL, NULL, rd_html_done, q);
	return 1;
}
/* 1.6.4 (docs/plan-1.6.4.md Part 17, item 3): Oracle's fingerprinting protection in Lite's tabs, the shell's script (iso/shell/fp.js,
   FP_JS from rudolf-fp.h) in the page's world at document start in every frame: canvas, WebGL and audio readback changed a little for
   each site (the top frame's registrable domain) in each session, WebGL's names by family, processors and memory, media devices'
   names, and no address of this computer's in WebRTC's candidates (rtc). The key: 16 random bytes made at this start (in memory
   only), then one for each partition (HMAC-SHA256 of the partition's name: an account's, or a private window's own, new each
   time), from which the script works out each site's; the page never sees either. */
static const char *fp_key(void)
{
	static char k[33]; if (k[0]) return k;
	unsigned char b[16]; if (getrandom(b, sizeof b, 0) != (ssize_t)sizeof b) { FILE *f = fopen("/dev/urandom", "rb"); if (!f || fread(b, 1, sizeof b, f) != sizeof b) { for (unsigned i = 0; i < sizeof b; i++) b[i] = (unsigned char)g_random_int(); } if (f) fclose(f); }
	for (int i = 0; i < 16; i++) snprintf(k + i * 2, 3, "%02x", b[i]);
	return k;
}
/* (item 5) the account's setting, from the desktop's op "fp" {cfg: {m: std|strict|off, off: [sites set to Off]}} (desktop/orafp64.js):
   given to the script with the key, in the user script's own text (which no page can read), and fp.js chooses each frame's mode from it
   for the top frame's site: the page gets only that mode and its site's key. A change gives every tab its script again (its next page) */
static char FP_D[8] = "std";
static GString *FP_OFF;   /* the sites set to Off, as a JSON array of checked names ([a-z0-9.-] only) */
static WebKitUserScript *fp_script(const char *part)
{
	gchar *pk = g_compute_hmac_for_string(G_CHECKSUM_SHA256, (const guchar *)fp_key(), 32, part, -1);
	GString *j = g_string_new("(function(){try{"); g_string_append(j, FP_JS);
	g_string_append_printf(j, "(self,{m:'std',K:'%s',rtc:1,d:'%s',off:%s})}catch(e){}})()", pk, FP_D, FP_OFF ? FP_OFF->str : "[]");
	WebKitUserScript *s = webkit_user_script_new(j->str, WEBKIT_USER_CONTENT_INJECT_ALL_FRAMES, WEBKIT_USER_SCRIPT_INJECT_AT_DOCUMENT_START, NULL, NULL);
	g_string_free(j, TRUE); g_free(pk); return s;
}
/* (1.6.4, track Q) WebKitGTK 2.52's pointer lock on X (PointerLockManagerX11) asks for the view's X window, GDK_WINDOW_XID, which
   makes the view's GdkWindow a native window of its own; with no graphics card (--draw=soft) what the view then draws stays in cairo's
   image of that window and never reaches the screen: a locked game (Quake) froze on its last picture while its canvas went on, and
   letting the mouse go did not bring it back. Flushing the window's surface after each draw puts it on the screen. (Views whose window
   is not native draw through their window's own buffer and need nothing.) The same in rudolf-native.c. */
static gboolean view_flush(GtkWidget *w, cairo_t *cr, gpointer u)
{
	(void)u; GdkWindow *gw = gtk_widget_get_window(w);
	if (gw && gdk_window_has_native(gw)) cairo_surface_flush(cairo_get_target(cr));
	return FALSE;
}
static tab *tab_new(const char *tid, const char *part, WebKitWebView *related)
{
	tab *t = g_new0(tab, 1); snprintf(t->tid, sizeof t->tid, "%s", tid); snprintf(t->part, sizeof t->part, "%s", part);
	WebKitUserContentManager *ucm = webkit_user_content_manager_new();
	webkit_user_content_manager_register_script_message_handler_in_world(ucm, "rudolfTab", "rudolf");
	g_signal_connect(ucm, "script-message-received::rudolfTab", G_CALLBACK(on_tab_msg), t);
	t->fps = fp_script(part); webkit_user_content_manager_add_script(ucm, t->fps);   /* (1.6.4 Part 17) */
	webkit_user_content_manager_add_script(ucm, webkit_user_script_new_for_world(PAGE_JS, WEBKIT_USER_CONTENT_INJECT_TOP_FRAME, WEBKIT_USER_SCRIPT_INJECT_AT_DOCUMENT_START, "rudolf", NULL, NULL));
	if (strncmp(part, "priv-", 5)) { t->pws = webkit_user_script_new_for_world(PW_JS, WEBKIT_USER_CONTENT_INJECT_TOP_FRAME, WEBKIT_USER_SCRIPT_INJECT_AT_DOCUMENT_START, "rudolf", NULL, NULL); webkit_user_content_manager_add_script(ucm, t->pws); }   /* (1.6.3) */
	if (related) t->view = GTK_WIDGET(g_object_new(WEBKIT_TYPE_WEB_VIEW, "related-view", related, "user-content-manager", ucm, NULL));
	else t->view = GTK_WIDGET(g_object_new(WEBKIT_TYPE_WEB_VIEW, "web-context", ctx_for(part), "user-content-manager", ucm, NULL));
	g_signal_connect_after(t->view, "draw", G_CALLBACK(view_flush), NULL);   /* (1.6.4, track Q: see view_flush) */
	WebKitSettings *s = webkit_web_view_get_settings(WEBKIT_WEB_VIEW(t->view));
	g_object_set(s, "enable-javascript", TRUE, "enable-webaudio", TRUE, "enable-media-stream", TRUE, "enable-webgl", TRUE, "enable-fullscreen", TRUE,
		"enable-developer-extras", FALSE, "javascript-can-open-windows-automatically", FALSE, "enable-back-forward-navigation-gestures", TRUE, NULL);
	webkit_settings_set_hardware_acceleration_policy(s, HWPOL);
	t->box = gtk_event_box_new(); gtk_event_box_set_visible_window(GTK_EVENT_BOX(t->box), TRUE);
	gtk_widget_set_halign(t->box, GTK_ALIGN_START); gtk_widget_set_valign(t->box, GTK_ALIGN_START);
	gtk_container_add(GTK_CONTAINER(t->box), t->view); gtk_widget_show(t->view);
	gtk_overlay_add_overlay(GTK_OVERLAY(overlay), t->box);
	g_signal_connect(t->box, "realize", G_CALLBACK(on_box_realize), t);
	g_signal_connect(t->box, "size-allocate", G_CALLBACK(on_box_size), t);
	g_signal_connect(t->view, "load-changed", G_CALLBACK(on_tab_load), t);
	g_signal_connect(t->view, "load-failed", G_CALLBACK(on_tab_load_failed), t);
	g_signal_connect(t->view, "notify::uri", G_CALLBACK(on_tab_uri), t);
	g_signal_connect(t->view, "notify::title", G_CALLBACK(on_tab_title), t);
	g_signal_connect(t->view, "mouse-target-changed", G_CALLBACK(on_tab_hover), t);   /* (1.6.1) */
	g_signal_connect(t->view, "button-press-event", G_CALLBACK(on_tab_press), t);   /* (1.6.5) */
	g_signal_connect(t->view, "context-menu", G_CALLBACK(on_tab_ctx), t);   /* (1.6.4 Part 25: the page's right-click menu, with what was clicked) */
	g_signal_connect(t->view, "load-changed", G_CALLBACK(on_tab_rdload), t);   /* (1.6.1: reader mode) */
	g_signal_connect(t->view, "close", G_CALLBACK(on_tab_close), t);
	g_signal_connect(t->view, "web-process-terminated", G_CALLBACK(on_tab_gone), t);
	g_signal_connect(t->view, "focus-in-event", G_CALLBACK(on_tab_focus), t);
	g_signal_connect(t->view, "script-dialog", G_CALLBACK(on_tab_dialog), t);
	g_signal_connect(t->view, "run-file-chooser", G_CALLBACK(on_file_chooser), signin_tab(t) ? t : NULL);   /* (1.6.1; 1.6.3: the sign-in window's refused) */
	webrtc_on(webkit_web_view_get_settings(WEBKIT_WEB_VIEW(t->view)));
	g_signal_connect(t->view, "permission-request", G_CALLBACK(on_tab_perm), t);
	g_signal_connect(t->view, "enter-fullscreen", G_CALLBACK(on_tab_fs), t);
	g_signal_connect(t->view, "leave-fullscreen", G_CALLBACK(on_tab_unfs), t);
	g_signal_connect(t->view, "decide-policy", G_CALLBACK(on_tab_decide), t);
	g_signal_connect(t->view, "create", G_CALLBACK(on_tab_create), t);
	blk_apply_tab(t);   /* (1.6.1: ad and tracker blocking) */
	g_hash_table_insert(TABS, g_strdup(t->tid), t);
	return t;
}
static void tabs_reset(void)
{
	g_hash_table_remove_all(TABS);
	GHashTableIter i; gpointer k, v;
	g_hash_table_iter_init(&i, DLG); while (g_hash_table_iter_next(&i, &k, &v)) { webkit_script_dialog_close(v); webkit_script_dialog_unref(v); } g_hash_table_remove_all(DLG);
	g_hash_table_iter_init(&i, PERM); while (g_hash_table_iter_next(&i, &k, &v)) { webkit_permission_request_deny(v); g_object_unref(v); } g_hash_table_remove_all(PERM);
	fch_cancel_all();
}
/* downloads: where Chromium's go, as NAME.crdownload until complete (the desktop files them, dl27.js) */
static gboolean on_dl_dest(WebKitDownload *dl, gchar *sug, gpointer d)
{
	(void)d; char *base = g_path_get_basename(sug && *sug ? sug : "download");
	for (char *c = base; *c; c++) if (*c == '/' || (unsigned char)*c < 0x20) *c = '_';
	g_mkdir_with_parents("/run/rudolf/dl/.incoming", 0700);
	char *fin = g_build_filename("/run/rudolf/dl/.incoming", base, NULL);
	for (int n = 1; n < 1000 && g_file_test(fin, G_FILE_TEST_EXISTS); n++) { g_free(fin); char *nb = g_strdup_printf("%d-%s", n, base); fin = g_build_filename("/run/rudolf/dl/.incoming", nb, NULL); g_free(nb); }
	char *part = g_strconcat(fin, ".crdownload", NULL), *uri = g_filename_to_uri(part, NULL, NULL);
	webkit_download_set_destination(dl, uri);
	g_object_set_data_full(G_OBJECT(dl), "rudolf-final", fin, g_free); g_object_set_data_full(G_OBJECT(dl), "rudolf-part", part, g_free);
	g_free(uri); g_free(base); return TRUE;
}
static void on_dl_done(WebKitDownload *dl, gpointer d)
{
	(void)d; const char *p = g_object_get_data(G_OBJECT(dl), "rudolf-part"), *f = g_object_get_data(G_OBJECT(dl), "rudolf-final");
	if (p && f && g_object_get_data(G_OBJECT(dl), "rudolf-failed") == NULL) { if (rename(p, f)) note("download: could not finish %s", f); }
}
static void on_dl_fail(WebKitDownload *dl, GError *e, gpointer d)
{
	(void)e; (void)d; g_object_set_data(G_OBJECT(dl), "rudolf-failed", GINT_TO_POINTER(1));
	const char *p = g_object_get_data(G_OBJECT(dl), "rudolf-part"); if (p) unlink(p);
}
/* 1.6.1: the desktop page's own downloads too (a game's "Save to a file", in its frame). Left to WebKit, it asked
   where to save with GTK's file dialog, which went through Rudolf OS's portal: the portal's dialog is drawn in the
   desktop page, and GTK held the desktop's window for its own dialog meanwhile, so nothing could be clicked or typed
   and only the power button got out (the Vivobook, 2026-11-17). Now they go where every download goes, and the
   desktop files them into Downloads (dl27.js), as on the Standard desktop */
static void on_download(WebKitWebContext *c, WebKitDownload *dl, gpointer d)
{
	(void)c; (void)d; WebKitWebView *v = webkit_download_get_web_view(dl);
	g_signal_connect(dl, "decide-destination", G_CALLBACK(on_dl_dest), NULL);
	g_signal_connect(dl, "finished", G_CALLBACK(on_dl_done), NULL);
	g_signal_connect(dl, "failed", G_CALLBACK(on_dl_fail), NULL);
	GHashTableIter i; gpointer k, val; g_hash_table_iter_init(&i, TABS);
	while (g_hash_table_iter_next(&i, &k, &val)) if (((tab *)val)->view == GTK_WIDGET(v)) {
		if (signin_tab(val)) { webkit_download_cancel(dl); break; }   /* (1.6.3: a download the page starts itself, in the sign-in window: none) */
		WebKitURIRequest *rq = webkit_download_get_request(dl); GString *x = g_string_new("\"url\":"); json_str(x, rq ? webkit_uri_request_get_uri(rq) : "");
		g_string_append(x, ",\"started\":true"); tabev(val, "download", x->str); g_string_free(x, TRUE); break; }
}
/* 1.6.1: a page's file picker (<input type=file>: a game's "Load from a file", a site's upload), on the desktop and
   in Oracle's tabs: the desktop's own file dialog (linux26.js), drawn in its page, answers it. WebKit's own was GTK's
   through the portal, which held the window for a dialog drawn in that same window (the freeze above) */
static GHashTable *FCH; static int fch_n;
static gboolean on_file_chooser(WebKitWebView *v, WebKitFileChooserRequest *rq, gpointer d)
{
	if (!desk_ready || signin_tab(d)) { webkit_file_chooser_request_cancel(rq); return TRUE; }
	int id = ++fch_n; g_hash_table_insert(FCH, GINT_TO_POINTER(id), g_object_ref(rq));
	GString *m = g_string_new("{\"rudolfShell\":\"filechooser\",\"fid\":");
	g_string_append_printf(m, "%d,\"multiple\":%s,\"desk\":%s,\"accept\":[", id, webkit_file_chooser_request_get_select_multiple(rq) ? "true" : "false", GTK_WIDGET(v) == desk ? "true" : "false");
	const gchar * const *mt = webkit_file_chooser_request_get_mime_types(rq);
	for (int i = 0; mt && mt[i] && i < 32; i++) { if (i) g_string_append_c(m, ','); json_str(m, mt[i]); }
	g_string_append(m, "]}"); to_desk(m); return TRUE;
}
/* its answer: {fid, paths: [...]} (none: cancelled); only files in the home folder */
static void on_fch_answer(JSCValue *m)
{
	int id = (int)jnum(m, "fid", 0); WebKitFileChooserRequest *rq = g_hash_table_lookup(FCH, GINT_TO_POINTER(id)); if (!rq) return;
	JSCValue *a = jsc_value_object_get_property(m, "paths"); GPtrArray *p = g_ptr_array_new_with_free_func(g_free);
	if (a && jsc_value_is_array(a)) for (guint i = 0; i < 256; i++) {
		JSCValue *x = jsc_value_object_get_property_at_index(a, i); if (!x || !jsc_value_is_string(x)) { if (x) g_object_unref(x); break; }
		char *s = jsc_value_to_string(x); g_object_unref(x);
		if (g_str_has_prefix(s, "/home/rudolf/") && !strstr(s, "/../") && g_file_test(s, G_FILE_TEST_IS_REGULAR)) g_ptr_array_add(p, s); else g_free(s);
	}
	if (a) g_object_unref(a);
	if (p->len) { g_ptr_array_add(p, NULL); webkit_file_chooser_request_select_files(rq, (const gchar * const *)p->pdata); }
	else webkit_file_chooser_request_cancel(rq);
	g_ptr_array_free(p, TRUE); g_hash_table_remove(FCH, GINT_TO_POINTER(id));
}
static void fch_cancel_all(void)
{
	GHashTableIter i; gpointer k, v; g_hash_table_iter_init(&i, FCH);
	while (g_hash_table_iter_next(&i, &k, &v)) webkit_file_chooser_request_cancel(v);
	g_hash_table_remove_all(FCH);
}
static void cleared(GObject *o, GAsyncResult *r, gpointer d)
{
	GError *e = NULL; int ok = webkit_website_data_manager_clear_finish(WEBKIT_WEBSITE_DATA_MANAGER(o), r, &e); if (e) g_error_free(e);
	GString *m = g_string_new("{\"rudolfShell\":\"cleared\",\"id\":"); g_string_append_printf(m, "%d,\"ok\":%s}", GPOINTER_TO_INT(d), ok ? "true" : "false"); to_desk(m);
}
static int rect_of(JSCValue *a, int *x)
{
	if (!a || !jsc_value_is_array(a)) return 0;
	for (int i = 0; i < 4; i++) { JSCValue *v = jsc_value_object_get_property_at_index(a, i); if (!v || !jsc_value_is_number(v)) { if (v) g_object_unref(v); return 0; } x[i] = (int)jsc_value_to_double(v); g_object_unref(v); }
	return 1;
}
/* ------------------------------------------------------------------ 1.6.1 (docs/plan-1.6.1.md Part 10): find in page
   Oracle's find bar (desktop/orafind61.js) asks "find" {text, mc, back, again, id}, "findstop", "findsel" {id}, as of the Chromium
   shell; WebKit's own find controller searches (every match highlighted) and counts. It does not say which match is the current
   one, so that is counted here: the first (or the last, searching back), then one on or back with each "again", round at the ends.
   Answered with tabev find {id, n, i} ({id, sel} for findsel: the page's selected text, for the bar's box). */
typedef struct { char *q; int mc, n, i, id, step; } tfind;
static void tfind_free(gpointer p) { tfind *f = p; g_free(f->q); g_free(f); }
static void tfind_say(tab *t, tfind *f) { char x[96]; snprintf(x, sizeof x, "\"id\":%d,\"n\":%d,\"i\":%d", f->id, f->n, f->n ? f->i : 0); tabev(t, "find", x); }
static void on_find_found(WebKitFindController *fc, guint n, gpointer d)
{
	(void)fc; tab *t = d; tfind *f = FINDS ? g_hash_table_lookup(FINDS, t) : NULL; if (!f) return;
	/* (on to the next or back: WebKit then says 1, the one it went to; the count is the search's) */
	if (!f->step) f->n = (int)n; f->step = 0; if (f->i < 1 || f->i > f->n) f->i = f->i < 1 && f->i != -1 ? 1 : f->n; tfind_say(t, f);
}
static void on_find_failed(WebKitFindController *fc, gpointer d)
{
	(void)fc; tab *t = d; tfind *f = FINDS ? g_hash_table_lookup(FINDS, t) : NULL; if (!f) return; f->n = 0; f->i = 0; tfind_say(t, f);
}
typedef struct { char tid[64]; int id; } tfsel;
static void find_sel_done(GObject *o, GAsyncResult *res, gpointer p)
{
	tfsel *q = p; GError *e = NULL; JSCValue *v = webkit_web_view_evaluate_javascript_finish(WEBKIT_WEB_VIEW(o), res, &e);
	tab *t = TABS ? g_hash_table_lookup(TABS, q->tid) : NULL;
	if (v && t && jsc_value_is_string(v)) { char *s = jsc_value_to_string(v); if (strlen(s) <= 200 && !strchr(s, '\n')) { GString *x = g_string_new(""); g_string_append_printf(x, "\"id\":%d,\"sel\":", q->id); json_str(x, s); tabev(t, "find", x->str); g_string_free(x, TRUE); } g_free(s); }
	if (v) g_object_unref(v); if (e) g_error_free(e); g_free(q);
}
static int tab_find_op(tab *t, const char *op, JSCValue *m)
{
	if (strcmp(op, "find") && strcmp(op, "findstop") && strcmp(op, "findsel")) return 0;
	WebKitWebView *v = WEBKIT_WEB_VIEW(t->view); WebKitFindController *fc = webkit_web_view_get_find_controller(v);
	if (!FINDS) FINDS = g_hash_table_new_full(NULL, NULL, NULL, tfind_free);
	tfind *f = g_hash_table_lookup(FINDS, t);
	if (!strcmp(op, "findsel")) {
		tfsel *q = g_new0(tfsel, 1); snprintf(q->tid, sizeof q->tid, "%s", t->tid); q->id = (int)jnum(m, "id", 0);
		webkit_web_view_evaluate_javascript(v, "String(getSelection()||'').trim()", -1, "rudolf", NULL, NULL, find_sel_done, q); return 1;
	}
	char *q = !strcmp(op, "find") ? jstr(m, "text") : NULL;
	if (!q || !*q) { g_free(q); if (f) { webkit_find_controller_search_finish(fc); g_hash_table_remove(FINDS, t); } return 1; }
	if (strlen(q) > 500) q[500] = 0;
	if (!f) { f = g_new0(tfind, 1); g_hash_table_insert(FINDS, t, f);
		g_signal_connect(fc, "found-text", G_CALLBACK(on_find_found), t); g_signal_connect(fc, "failed-to-find-text", G_CALLBACK(on_find_failed), t); }
	int mc = jbool(m, "mc"), back = jbool(m, "back"), again = jbool(m, "again"); f->id = (int)jnum(m, "id", 0);
	if (again && f->q && !strcmp(f->q, q) && f->mc == mc && f->n > 0) {
		f->i = back ? (f->i <= 1 ? f->n : f->i - 1) : (f->i >= f->n ? 1 : f->i + 1); f->step = 1;
		if (back) webkit_find_controller_search_previous(fc); else webkit_find_controller_search_next(fc);
		g_free(q); return 1;
	}
	g_free(f->q); f->q = q; f->mc = mc; f->n = 0; f->i = back ? -1 : 0; f->step = 0;
	guint32 o = WEBKIT_FIND_OPTIONS_WRAP_AROUND | (mc ? 0 : WEBKIT_FIND_OPTIONS_CASE_INSENSITIVE) | (back ? WEBKIT_FIND_OPTIONS_BACKWARDS : 0);
	webkit_find_controller_search(fc, q, o, 1000);
	return 1;
}
/* ------------------------------------------------------------------ 1.6.1 (docs/plan-1.6.1.md Part 10): ad and tracker blocking
   As the Chromium shell (iso/shell/shell.js blockWhy) with WebKit's own content blocker: the desktop's op "block" {cfg: {on, b, tp, ex,
   off}} (whole domains blocked, blocked from other sites only, never blocked, and the sites it is turned off for) is compiled into a
   WebKitUserContentFilter (two: a private window's, which always blocks and knows no "off" sites) and given to every tab's content
   manager; a tab made later gets it at once. WebKit does not say what it blocked, so a script in the page's isolated world counts
   what the page's elements ask for from those domains (tabev adblock {n}). Nothing leaves this computer. The compiled filters are kept
   in the user's cache (the lists only: no page, no address). */
static WebKitUserContentFilterStore *BLK_STORE;
static WebKitUserContentFilter *BLK_F, *BLK_FP;   /* the filter for an account's tabs; for private ones */
static WebKitUserScript *BLK_JS, *BLK_JSP;         /* the counting script, each with its lists */
static int BLK_GEN;
static void blk_apply_tab(tab *t)
{
	WebKitUserContentManager *u = webkit_web_view_get_user_content_manager(WEBKIT_WEB_VIEW(t->view)); if (!u) return;
	int pv = !strncmp(t->part, "priv-", 5); webkit_user_content_manager_remove_all_filters(u);
	WebKitUserContentFilter *f = pv ? BLK_FP : BLK_F; if (f) webkit_user_content_manager_add_filter(u, f);
	WebKitUserScript *s = pv ? BLK_JSP : BLK_JS; if (s) webkit_user_content_manager_add_script(u, s);
}
static void blk_apply_all(void) { GHashTableIter i; gpointer k, v; if (!TABS) return; g_hash_table_iter_init(&i, TABS); while (g_hash_table_iter_next(&i, &k, &v)) blk_apply_tab(v); }
typedef struct { int gen, priv; } blkq;
static void blk_saved(GObject *o, GAsyncResult *r, gpointer d)
{
	blkq *q = d; GError *e = NULL; WebKitUserContentFilter *f = webkit_user_content_filter_store_save_finish(WEBKIT_USER_CONTENT_FILTER_STORE(o), r, &e);
	if (e) { fprintf(stderr, "rudolf-webkit: the blocking list did not compile: %s\n", e->message); g_error_free(e); }
	if (q->gen == BLK_GEN && f) { WebKitUserContentFilter **p = q->priv ? &BLK_FP : &BLK_F; if (*p) webkit_user_content_filter_unref(*p); *p = f; f = NULL; blk_apply_all(); }
	if (f) webkit_user_content_filter_unref(f); g_free(q);
}
static void blk_rx(GString *j, const char *d) { g_string_append(j, "^https?://([^/]*\\\\.)?"); for (const char *c = d; *c; c++) { if (*c == '.') g_string_append(j, "\\\\."); else g_string_append_c(j, *c); } g_string_append(j, "[:/]"); }
static int blk_dom(const char *d) { if (!d || !*d || strlen(d) > 253) return 0; for (const char *c = d; *c; c++) if (!(g_ascii_islower(*c) || g_ascii_isdigit(*c) || *c == '.' || *c == '-')) return 0; return strchr(d, '.') != NULL; }
/* the content blocker's rules (WebKit's JSON); NULL when nothing would be blocked */
static GString *blk_rules(char **b, char **tp, char **ex, char **off)
{
	GString *j = g_string_new("["); int n = 0;
	for (int k = 0; k < 2; k++) for (char **l = k ? tp : b; l && *l; l++) { if (!blk_dom(*l)) continue;
		g_string_append(j, n++ ? ",{\"trigger\":{\"url-filter\":\"" : "{\"trigger\":{\"url-filter\":\""); blk_rx(j, *l);
		g_string_append(j, k ? "\",\"load-type\":[\"third-party\"]},\"action\":{\"type\":\"block\"}}" : "\"},\"action\":{\"type\":\"block\"}}"); }
	if (!n) { g_string_free(j, TRUE); return NULL; }
	for (char **l = ex; l && *l; l++) { if (!blk_dom(*l)) continue; g_string_append(j, ",{\"trigger\":{\"url-filter\":\""); blk_rx(j, *l); g_string_append(j, "\"},\"action\":{\"type\":\"ignore-previous-rules\"}}"); }
	for (char **l = off; l && *l; l++) { if (!blk_dom(*l)) continue; g_string_append_printf(j, ",{\"trigger\":{\"url-filter\":\".*\",\"if-domain\":[\"*%s\"]},\"action\":{\"type\":\"ignore-previous-rules\"}}", *l); }
	g_string_append_c(j, ']'); return j;
}
static const char BLK_COUNT_JS[] = "(()=>{if(!B.priv&&!B.on){S(0);return}const L=l=>new Set(l),b=L(B.b),tp=L(B.tp),ex=L(B.ex),off=L(B.off);"
	"const inL=(h,s)=>{for(let x=h;;){if(s.has(x))return true;const i=x.indexOf('.');if(i<0)return false;x=x.slice(i+1)}};"
	"const D=new Set(['co.uk','org.uk','ac.uk','gov.uk','com.au','net.au','org.au','co.nz','co.jp','ne.jp','or.jp','co.kr','com.br','com.mx','com.ar','com.cn','com.tw','com.tr','co.in','co.za','com.sg','com.hk','co.il']);"
	"const site=h=>{const p=String(h||'').split('.');if(p.length<=2||/^\\d+$/.test(p[p.length-1]))return h;const l2=p.slice(-2).join('.');return D.has(l2)?p.slice(-3).join('.'):l2};"
	"const top=location.hostname.toLowerCase();if(!B.priv&&inL(top,off)){S(0);return}"
	"const blk=u=>{let h;try{const x=new URL(u,location.href);if(!/^(https?|wss?):$/.test(x.protocol))return false;h=x.hostname.toLowerCase()}catch(e){return false}if(inL(h,ex))return false;return inL(h,b)||(inL(h,tp)&&site(h)!==site(top))};"
	"const seen=new Set();let tm=0;const say=()=>{tm=0;S(seen.size)};S(0);"
	"const chk=el=>{if(!el.getAttribute)return;const u=el.getAttribute('src')||(el.tagName=='LINK'&&el.getAttribute('href'))||(el.tagName=='OBJECT'&&el.getAttribute('data'));if(u&&!seen.has(u)&&blk(u)){seen.add(u);if(!tm)tm=setTimeout(say,250)}};"
	"const scan=r=>{if(r.nodeType!=1)return;chk(r);r.querySelectorAll&&r.querySelectorAll('[src],link[href],object[data]').forEach(chk)};"
	"new MutationObserver(ms=>ms.forEach(m=>{if(m.type=='attributes')chk(m.target);else m.addedNodes.forEach(scan)})).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['src','href','data']});"
	"if(document.documentElement)scan(document.documentElement)})()";
static WebKitUserScript *blk_script(const char *cfgjson, int priv)
{
	GString *j = g_string_new("(()=>{const S=n=>{try{window.webkit.messageHandlers.rudolfTab.postMessage({blk:n})}catch(e){}};const B=");
	g_string_append(j, cfgjson); g_string_append_printf(j, ";B.priv=%s;", priv ? "true" : "false"); g_string_append(j, BLK_COUNT_JS); g_string_append(j, "})()");
	WebKitUserScript *s = webkit_user_script_new_for_world(j->str, WEBKIT_USER_CONTENT_INJECT_TOP_FRAME, WEBKIT_USER_SCRIPT_INJECT_AT_DOCUMENT_START, "rudolf", NULL, NULL);
	g_string_free(j, TRUE); return s;
}
static int tab_block_op(const char *op, JSCValue *m)
{
	if (strcmp(op, "block")) return 0;
	JSCValue *c = jsc_value_object_get_property(m, "cfg"); if (!c || !jsc_value_is_object(c)) { if (c) g_object_unref(c); return 1; }
	int on = jbool(c, "on"); char **b = str_list(c, "b"), **tp = str_list(c, "tp"), **ex = str_list(c, "ex"), **off = str_list(c, "off");
	char *cj = jsc_value_to_json(c, 0); BLK_GEN++;
	/* (the counting scripts: the old ones out of every tab, the new ones in) */
	GHashTableIter i; gpointer k, v;
	if (TABS) { g_hash_table_iter_init(&i, TABS); while (g_hash_table_iter_next(&i, &k, &v)) { WebKitUserContentManager *u = webkit_web_view_get_user_content_manager(WEBKIT_WEB_VIEW(((tab *)v)->view));
		if (u && BLK_JS) webkit_user_content_manager_remove_script(u, BLK_JS); if (u && BLK_JSP) webkit_user_content_manager_remove_script(u, BLK_JSP); } }
	if (BLK_JS) webkit_user_script_unref(BLK_JS); if (BLK_JSP) webkit_user_script_unref(BLK_JSP);
	BLK_JS = cj ? blk_script(cj, 0) : NULL; BLK_JSP = cj ? blk_script(cj, 1) : NULL;
	if (BLK_F) { webkit_user_content_filter_unref(BLK_F); BLK_F = NULL; } if (BLK_FP) { webkit_user_content_filter_unref(BLK_FP); BLK_FP = NULL; }
	if (!BLK_STORE) { char *dir = g_build_filename(g_get_user_cache_dir(), "rudolf-webkit-blocking", NULL); BLK_STORE = webkit_user_content_filter_store_new(dir); g_free(dir); }
	for (int pv = 0; pv < 2; pv++) {
		GString *r = (pv || on) ? blk_rules(b, tp, ex, pv ? NULL : off) : NULL; if (!r) continue;
		blkq *q = g_new0(blkq, 1); q->gen = BLK_GEN; q->priv = pv; GBytes *by = g_bytes_new(r->str, r->len);
		webkit_user_content_filter_store_save(BLK_STORE, pv ? "rudolf-block-private" : "rudolf-block", by, NULL, blk_saved, q);
		g_bytes_unref(by); g_string_free(r, TRUE);
	}
	blk_apply_all();
	g_strfreev(b); g_strfreev(tp); g_strfreev(ex); g_strfreev(off); g_free(cj); g_object_unref(c);
	return 1;
}
/* (1.6.4 Part 17, item 5) the fingerprinting protection's setting: see fp_script */
static int tab_fp_op(const char *op, JSCValue *m)
{
	if (strcmp(op, "fp")) return 0;
	JSCValue *c = jsc_value_object_get_property(m, "cfg"); if (!c || !jsc_value_is_object(c)) { if (c) g_object_unref(c); return 1; }
	char *md = jstr(c, "m"); snprintf(FP_D, sizeof FP_D, "%s", md && (!strcmp(md, "strict") || !strcmp(md, "off")) ? md : "std"); g_free(md);
	char **off = str_list(c, "off"); if (!FP_OFF) FP_OFF = g_string_new(""); g_string_assign(FP_OFF, "["); int n = 0;
	for (char **l = off; *l; l++) { size_t k = strlen(*l); if (!k || k > 253 || strspn(*l, "abcdefghijklmnopqrstuvwxyz0123456789.-") != k) continue;
		g_string_append_printf(FP_OFF, n++ ? ",\"%s\"" : "\"%s\"", *l); }
	g_string_append_c(FP_OFF, ']'); g_strfreev(off); g_object_unref(c);
	GHashTableIter i; gpointer k, v; if (!TABS) return 1; g_hash_table_iter_init(&i, TABS);
	while (g_hash_table_iter_next(&i, &k, &v)) { tab *t = v; WebKitUserContentManager *u = webkit_web_view_get_user_content_manager(WEBKIT_WEB_VIEW(t->view)); if (!u) continue;
		if (t->fps) { webkit_user_content_manager_remove_script(u, t->fps); webkit_user_script_unref(t->fps); }
		t->fps = fp_script(t->part); webkit_user_content_manager_add_script(u, t->fps); }
	return 1;
}
static void on_tab_op(JSCValue *m)
{
	char *op = jstr(m, "op"), *tid = jstr(m, "tid"); if (!op) { g_free(tid); return; }
	tab *t = tid ? g_hash_table_lookup(TABS, tid) : NULL;
	if (t && tab_reader_op(t, op, m)) { g_free(op); g_free(tid); return; }   /* (1.6.1: reader mode) */
	if (t && insp_op(t, op, m)) { g_free(op); g_free(tid); return; }   /* (1.6.4 Part 6: Inspect) */
	if (!strcmp(op, "fw")) {
		JSCValue *r = jsc_value_object_get_property(m, "rules");
		if (r && jsc_value_is_object(r)) { FW.on = jbool(r, "on"); char *md = jstr(r, "mode"); snprintf(FW.mode, sizeof FW.mode, "%s", md ? md : "open"); g_free(md);
			g_strfreev(FW.block); g_strfreev(FW.trust); FW.block = str_list(r, "block"); FW.trust = str_list(r, "trust"); }
		if (r) g_object_unref(r);
	} else if (!strcmp(op, "dialog")) {
		int did = (int)jnum(m, "did", 0); WebKitScriptDialog *dl = g_hash_table_lookup(DLG, GINT_TO_POINTER(did));
		if (dl) { int ok = jbool(m, "ok"); WebKitScriptDialogType ty = webkit_script_dialog_get_dialog_type(dl);
			if (ty == WEBKIT_SCRIPT_DIALOG_CONFIRM || ty == WEBKIT_SCRIPT_DIALOG_BEFORE_UNLOAD_CONFIRM) webkit_script_dialog_confirm_set_confirmed(dl, ok);
			else if (ty == WEBKIT_SCRIPT_DIALOG_PROMPT && ok) { char *tx = jstr(m, "text"); webkit_script_dialog_prompt_set_text(dl, tx ? tx : ""); g_free(tx); }
			webkit_script_dialog_close(dl); g_hash_table_remove(DLG, GINT_TO_POINTER(did)); webkit_script_dialog_unref(dl); }
	} else if (!strcmp(op, "perm")) {
		int pid = (int)jnum(m, "pid", 0); WebKitPermissionRequest *p = g_hash_table_lookup(PERM, GINT_TO_POINTER(pid));
		if (p) { if (jbool(m, "allow")) webkit_permission_request_allow(p); else webkit_permission_request_deny(p); g_hash_table_remove(PERM, GINT_TO_POINTER(pid)); g_object_unref(p); }
	} else if (!strcmp(op, "blur")) gtk_widget_grab_focus(desk);
	else if (!strcmp(op, "dark")) {
		DARK = jbool(m, "on"); GHashTableIter i; gpointer k, v; g_hash_table_iter_init(&i, TABS);
		while (g_hash_table_iter_next(&i, &k, &v)) webkit_web_view_run_javascript(WEBKIT_WEB_VIEW(((tab *)v)->view), DARK ? DARK_ON : DARK_OFF, NULL, NULL, NULL);
	} else if (!strcmp(op, "ruffle")) {
		/* Ruffle's own copy and settings, as the desktop's Flash Player (the desktop sends them) */
		JSCValue *c = jsc_value_object_get_property(m, "cfg"); RUFFLE_JS[0] = 0;
		if (c && jsc_value_is_object(c) && jbool(c, "on")) {
			char **u = str_list(c, "urls"); JSCValue *cf = jsc_value_object_get_property(c, "config"); char *cfj = cf ? jsc_value_to_json(cf, 0) : NULL;
			GString *j = g_string_new("(()=>{if(document.documentElement.dataset.rudolfRuffle)return;document.documentElement.dataset.rudolfRuffle='1';"
				"window.RufflePlayer=window.RufflePlayer||{};window.RufflePlayer.config=Object.assign({unmuteOverlay:'visible',warnOnUnsupportedContent:false},");
			g_string_append(j, cfj && *cfj == '{' ? cfj : "{}"); g_string_append(j, ",window.RufflePlayer.config||{});const U=[");
			for (int i = 0, n = 0; u && u[i] && n < 4; i++) if (http_url(u[i])) { if (n++) g_string_append_c(j, ','); json_str(j, u[i]); }
			g_string_append(j, "];let i=0;const next=()=>{if(i>=U.length)return;const s=document.createElement('script');s.src=U[i++];s.onerror=()=>{s.remove();next()};(document.head||document.documentElement).appendChild(s)};next()})()");
			if (j->len < sizeof RUFFLE_JS) memcpy(RUFFLE_JS, j->str, j->len + 1);
			g_string_free(j, TRUE); g_strfreev(u); g_free(cfj); if (cf) g_object_unref(cf);
		}
		if (c) g_object_unref(c);
	} else if (tab_fp_op(op, m)) {   /* (1.6.4 Part 17, item 5: the fingerprinting protection's setting) */
	} else if (tab_block_op(op, m)) {   /* (1.6.1: ad and tracker blocking) */
	} else if (!strcmp(op, "webdir") || !strcmp(op, "drop")) {
		/* (1.6.0 Part 22) "webdir" {part, dir}: where that account's websites are kept from its next tab ("" the shared way); only a
		   folder under /persist/oracle/. "drop" {part}: the account signed out: its tabs closed and its context let go, so its files
		   are closed before its folder is locked */
		char *part = jstr(m, "part"), *dir = jstr(m, "dir"); char safe[48]; int n = 0;
		for (char *c = part ? part : ""; *c && n < 40; c++) if (g_ascii_isalnum(*c) || *c == '_' || *c == '-') safe[n++] = *c; safe[n] = 0;
		const char *root = getenv("RUDOLF_WEBDIR_ROOT"); if (!root) root = "/persist/oracle/";
		if (*safe && strncmp(safe, "priv-", 5)) {
			int dropping = !strcmp(op, "drop"), ok = dropping || !dir || !*dir || (!strncmp(dir, root, strlen(root)) && !strstr(dir, "..") && g_file_test(dir, G_FILE_TEST_IS_DIR));
			if (ok) {
				if (dropping) { GHashTableIter i; gpointer k, v; g_hash_table_iter_init(&i, TABS); while (g_hash_table_iter_next(&i, &k, &v)) if (!strcmp(((tab *)v)->part, safe)) g_hash_table_iter_remove(&i); }
				int used = 0; { GHashTableIter i; gpointer k, v; g_hash_table_iter_init(&i, TABS); while (g_hash_table_iter_next(&i, &k, &v)) if (!strcmp(((tab *)v)->part, safe)) used = 1; }
				if (!used) g_hash_table_remove(CTX, safe);
				if (dropping || !dir || !*dir) g_hash_table_remove(WEBDIR, safe); else g_hash_table_insert(WEBDIR, g_strdup(safe), g_strdup(dir));
			} else fprintf(stderr, "rudolf-webkit: %s is not an account's website folder\n", dir);
		}
		g_free(part); g_free(dir);
	} else if (!strcmp(op, "clear")) {
		char *part = jstr(m, "part"); int id = (int)jnum(m, "id", 0);
		if (part) { char safe[48]; int n = 0; for (char *c = part; *c && n < 40; c++) if (g_ascii_isalnum(*c) || *c == '_' || *c == '-') safe[n++] = *c; safe[n] = 0;
			webkit_website_data_manager_clear(webkit_web_context_get_website_data_manager(ctx_for(*safe ? safe : "x")), WEBKIT_WEBSITE_DATA_ALL, 0, NULL, cleared, GINT_TO_POINTER(id)); }
		g_free(part);
	} else if (!strcmp(op, "open")) {
		char *adopt = jstr(m, "adopt"), *u = jstr(m, "url"), *part = jstr(m, "part");
		tab *a = adopt ? g_hash_table_lookup(TABS, adopt) : NULL;
		if (a) { gpointer ok = NULL; g_hash_table_steal_extended(TABS, adopt, &ok, NULL); g_free(ok); snprintf(a->tid, sizeof a->tid, "%s", tid ? tid : "x"); g_hash_table_insert(TABS, g_strdup(a->tid), a); }
		else if (tid && !t && g_hash_table_size(TABS) < 60) {
			char safe[48]; int n = 0; for (char *c = part ? part : "x"; *c && n < 40; c++) if (g_ascii_isalnum(*c) || *c == '_' || *c == '-') safe[n++] = *c; safe[n] = 0;
			tab *nt = tab_new(tid, *safe ? safe : "x", NULL);
			if (http_url(u)) webkit_web_view_load_uri(WEBKIT_WEB_VIEW(nt->view), u);
		}
		g_free(adopt); g_free(u); g_free(part);
	} else if (t && tab_find_op(t, op, m)) {   /* (1.6.1: find in page) */
	} else if (t && tab_pw_op(t, op, m)) {   /* (1.6.3: Oracle's passwords: the fill) */
	} else if (t) {
		WebKitWebView *v = WEBKIT_WEB_VIEW(t->view);
		if (!strcmp(op, "go")) { char *u = jstr(m, "url"); if (http_url(u)) { oa_set(t, 0); webkit_web_view_load_uri(v, u); } g_free(u); }
		else if (!strcmp(op, "back")) webkit_web_view_go_back(v);
		else if (!strcmp(op, "forward")) webkit_web_view_go_forward(v);
		else if (!strcmp(op, "reload")) webkit_web_view_reload(v);
		else if (!strcmp(op, "stop")) webkit_web_view_stop_loading(v);
		else if (!strcmp(op, "zoom")) { double z = jnum(m, "z", 1); webkit_web_view_set_zoom_level(v, z < .25 ? .25 : z > 5 ? 5 : z); }
		else if (!strcmp(op, "focus")) gtk_widget_grab_focus(t->view);
		else if (!strcmp(op, "close")) g_hash_table_remove(TABS, t->tid);
		else if (!strcmp(op, "notice")) {   /* 1.5.9 (plan 9.2b): a notice inside the page, in the top layer (above its full screen) */
			char *x = jstr(m, "text"); int sec = (int)jnum(m, "s", 12); if (sec < 3) sec = 3; if (sec > 30) sec = 30;
			GString *j = g_string_new("(()=>{try{const o=document.getElementById('rudolf-notice');o&&o.remove();const d=document.createElement('div');d.id='rudolf-notice';d.setAttribute('popover','manual');"
				"d.style.cssText='position:fixed;inset:auto auto 24px 50%;transform:translateX(-50%);margin:0;max-width:560px;padding:12px 18px;border:0;border-radius:10px;background:rgba(20,20,24,.92);color:#fff;font:15px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.5);z-index:2147483647';d.textContent='\\u26a0 '+");
			json_str(j, x ? x : ""); g_string_append_c(j, ';');
			/* (with btn: a button that answers tabev notice {id}, pressed by a person only: isTrusted; in the "rudolf"
			   world, where rudolfTab's handler is) */
			char *btn = jstr(m, "btn"); int id = (int)jnum(m, "id", 0);
			if (btn && *btn) { if (strlen(btn) > 40) btn[40] = 0;
				g_string_append(j, "const b=document.createElement('button');b.textContent="); json_str(j, btn);
				g_string_append_printf(j, ";b.style.cssText='margin-left:12px;padding:4px 12px;border:0;border-radius:6px;background:#fff;color:#111;font:inherit;cursor:pointer';"
					"b.onclick=e=>{if(!e.isTrusted)return;try{window.webkit.messageHandlers.rudolfTab.postMessage({notice:%d})}catch(x){}d.remove()};d.appendChild(b);", id); }
			g_string_append_printf(j, "(document.body||document.documentElement).appendChild(d);try{d.showPopover()}catch(e){}setTimeout(()=>d.remove(),%d)}catch(e){}})()", sec * 1000);
			webkit_web_view_evaluate_javascript(v, j->str, -1, "rudolf", NULL, NULL, NULL, NULL); g_string_free(j, TRUE); g_free(x); g_free(btn); }
		else if (!strcmp(op, "busy")) { busy_q *q = g_new0(busy_q, 1); snprintf(q->tid, sizeof q->tid, "%s", t->tid); q->id = (int)jnum(m, "id", 0);
			q->audio = webkit_web_view_is_playing_audio(v); webkit_web_view_evaluate_javascript(v, BUSY_JS, -1, NULL, NULL, NULL, busy_done, q); }
		else if (!strcmp(op, "place")) {
			JSCValue *r = jsc_value_object_get_property(m, "r"), *vis = jsc_value_object_get_property(m, "vis"); int x[4];
			if (rect_of(r, x) && x[2] > 0 && x[3] > 0) {
				t->x = x[0]; t->y = x[1]; t->w = x[2]; t->h = x[3]; t->z = (int)jnum(m, "z", 0); t->shown = 1;
				if (t->vis) cairo_region_destroy(t->vis); t->vis = NULL;
				if (vis && jsc_value_is_array(vis)) {
					t->vis = cairo_region_create();
					for (guint i = 0; i < 200; i++) { JSCValue *e = jsc_value_object_get_property_at_index(vis, i); int y[4];
						if (!e || jsc_value_is_undefined(e)) { if (e) g_object_unref(e); break; }
						if (rect_of(e, y)) { cairo_rectangle_int_t rc = {y[0], y[1], y[2], y[3]}; cairo_region_union_rectangle(t->vis, &rc); }
						g_object_unref(e); }
					if (cairo_region_is_empty(t->vis)) t->shown = 0;
				}
			} else t->shown = 0;
			if (r) g_object_unref(r); if (vis) g_object_unref(vis);
			apply_place(t);
		}
	}
	g_free(op); g_free(tid);
}

/* ------------------------------------------------------------------ the desktop page */
static int local_or_not_web(const char *u)
{
	if (strncmp(u, "http:", 5) && strncmp(u, "https:", 6)) return 1;   /* data:, blob:, about:, the page's own frames */
	return !strncmp(u, "http://127.0.0.1:", 17) || !strncmp(u, "http://localhost:", 17);
}
static gboolean on_permission(WebKitWebView *v, WebKitPermissionRequest *req, gpointer d)
{
	(void)v; (void)d; webkit_permission_request_allow(req); return TRUE;
}
static gboolean on_decide(WebKitWebView *v, WebKitPolicyDecision *dec, WebKitPolicyDecisionType type, gpointer d)
{
	(void)v; (void)d;
	if (type != WEBKIT_POLICY_DECISION_TYPE_NAVIGATION_ACTION) return FALSE;   /* the page's frames: as they like */
	WebKitNavigationAction *a = webkit_navigation_policy_decision_get_navigation_action(WEBKIT_NAVIGATION_POLICY_DECISION(dec));
	const char *u = webkit_uri_request_get_uri(webkit_navigation_action_get_request(a));
	if (u && !local_or_not_web(u)) { fprintf(stderr, "rudolf-webkit: not leaving the desktop for %s\n", u); webkit_policy_decision_ignore(dec); return TRUE; }
	return FALSE;
}
/* 1.6.1 (docs/plan-1.6.1.md Part 3, from 1.5.8: stutter in Oracle's tabs on Lite): in mixed drawing, only the desktop page's
   own web process paints on the processor (the desktop staying light); Oracle's tabs' processes, started later, are painted
   by the graphics card, as "Use it for games and the desktop" does. WebKit's processes take Skia's settings from the
   environment they start with: set for the desktop's, taken away once it runs (its page committed), set again before it is
   started again after it stopped. */
static char CPU_THREADS[8];
static void desk_cpu_paint(int on)
{
	if (DRAW != DRAW_MIXED) return;
	if (on) { g_setenv("WEBKIT_SKIA_ENABLE_CPU_RENDERING", "1", TRUE); g_setenv("WEBKIT_SKIA_CPU_PAINTING_THREADS", CPU_THREADS, TRUE); }
	else { g_unsetenv("WEBKIT_SKIA_ENABLE_CPU_RENDERING"); g_unsetenv("WEBKIT_SKIA_CPU_PAINTING_THREADS"); }
}
static gboolean reload_later(gpointer v) { webkit_web_view_load_uri(WEBKIT_WEB_VIEW(v), url); return G_SOURCE_REMOVE; }
static void on_terminated(WebKitWebView *v, WebKitWebProcessTerminationReason r, gpointer d)
{
	(void)d; fprintf(stderr, "rudolf-webkit: the page stopped (%d), loading it again\n", (int)r);
	desk_ready = 0; tabs_reset(); desk_cpu_paint(1); g_timeout_add_seconds(1, reload_later, v);
}
static GtkWidget *on_create(WebKitWebView *v, WebKitNavigationAction *a, gpointer d)
{
	/* a new window asked for by the desktop page itself: a website goes where the desktop sends websites */
	(void)v; (void)d; const char *u = webkit_uri_request_get_uri(webkit_navigation_action_get_request(a));
	if (http_url(u) && !local_or_not_web(u)) { GString *m = g_string_new("{\"rudolfShell\":\"newwindow\",\"url\":"); json_str(m, u); g_string_append_c(m, '}'); to_desk(m); }
	return NULL;
}
static gboolean hello(gpointer d)
{
	(void)d; if (desk_ready < 0) { hello_timer = 0; return G_SOURCE_REMOVE; }
	desk_ready = 1; to_desk(g_string_new("{\"rudolfShell\":\"hello\",\"version\":\"webkit-1.5.8\",\"caps\":[\"tabs\",\"dark\",\"inspect\"]}"));   /* (1.6.4 Part 6: "inspect", insp_op) */
	return G_SOURCE_CONTINUE;
}
static void on_desk_load(WebKitWebView *v, WebKitLoadEvent e, gpointer d)
{
	(void)v; (void)d;
	if (e == WEBKIT_LOAD_STARTED || e == WEBKIT_LOAD_COMMITTED) { if (hello_timer) g_source_remove(hello_timer); hello_timer = 0; desk_ready = 0; tabs_reset(); }
	if (e == WEBKIT_LOAD_COMMITTED) desk_cpu_paint(0);   /* (1.6.1: the desktop's process runs: tabs' are the graphics card's) */
	if (e == WEBKIT_LOAD_FINISHED) { hello(NULL); hello_timer = g_timeout_add_seconds(1, hello, NULL); }
}
static void on_desk_msg(WebKitUserContentManager *u, WebKitJavascriptResult *r, gpointer d)
{
	(void)u; (void)d; JSCValue *m = webkit_javascript_result_get_js_value(r); if (!jsc_value_is_object(m)) return;
	char *k = jstr(m, "rudolfShell"); if (!k) return;
	if (!strcmp(k, "ready")) { if (hello_timer) g_source_remove(hello_timer); hello_timer = 0; desk_ready = 1; }
	else if (!strcmp(k, "ping")) { GString *p = g_string_new(""); g_string_append_printf(p, "{\"rudolfShell\":\"pong\",\"id\":%d}", (int)jnum(m, "id", 0)); to_desk(p); }
	else if (!strcmp(k, "tab")) on_tab_op(m);
	else if (!strcmp(k, "filechooser")) on_fch_answer(m);
	g_free(k);
}

int main(int argc, char **argv)
{
	int w = 0, h = 0;
	for (int i = 1; i < argc; i++) {
		if (!strncmp(argv[i], "--size=", 7)) { if (sscanf(argv[i] + 7, "%dx%d", &w, &h) != 2) w = h = 0; }
		else if (!strcmp(argv[i], "--draw=soft") || !strcmp(argv[i], "--software")) DRAW = DRAW_SOFT;
		else if (!strcmp(argv[i], "--draw=mixed")) DRAW = DRAW_MIXED;
		else if (!strcmp(argv[i], "--draw=gpu")) DRAW = DRAW_GPU;
		else if (!strncmp(argv[i], "http://127.0.0.1:", 17)) url = argv[i];
	}
	if (DRAW == DRAW_SOFT) HWPOL = WEBKIT_HARDWARE_ACCELERATION_POLICY_NEVER;
	if (DRAW == DRAW_MIXED) {   /* (WebKitGTK 2.52: read by the web processes, which inherit the environment) */
		int c = (int)g_get_num_processors() - 1; snprintf(CPU_THREADS, sizeof CPU_THREADS, "%d", c < 1 ? 1 : c > 8 ? 8 : c);
		desk_cpu_paint(1);   /* (1.6.1: the desktop's process only: desk_cpu_paint) */
	}
	g_set_prgname("RudolfDesktop"); gdk_set_program_class("RudolfDesktop");
	gtk_init(&argc, &argv);
	/* (1.6.3, litesame163_t.sh: Lite drawn as Chromium, as rudolf-native's windows are) the page's text as Chromium draws it:
	   slight hinting; without XSETTINGS GTK gives WebKit full hinting, its letters wider than Chromium's; (1.6.4 Part 27) smoothed
	   as fontconfig asks, subpixel or grey, as Chromium's (fcrgba.h). And the
	   dates and times in Chromium's locale when the system has none (en-US: a time field "07:00 AM", not the C locale's "07:00") */
	if (!getenv("RUDOLF_WEBKIT_GTKHINT")) g_object_set(gtk_settings_get_default(), "gtk-xft-antialias", 1, "gtk-xft-hinting", 1, "gtk-xft-hintstyle", "hintslight", "gtk-xft-rgba", fc_rgba(), NULL);
	{ const char *l = getenv("LC_ALL"); if (!l || !*l) l = getenv("LC_TIME"); if (!l || !*l) l = getenv("LANG");
	  if (!l || !*l || !strcmp(l, "C") || !strncmp(l, "C.", 2) || !strcmp(l, "POSIX")) { g_unsetenv("LC_ALL"); g_unsetenv("LC_TIME"); g_setenv("LANG", "en_US.UTF-8", TRUE); } }
	TABS = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, tab_free);
	CTX = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, g_object_unref);
	WEBDIR = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, g_free);
	DLG = g_hash_table_new(g_direct_hash, g_direct_equal); PERM = g_hash_table_new(g_direct_hash, g_direct_equal);
	FCH = g_hash_table_new_full(g_direct_hash, g_direct_equal, NULL, g_object_unref);
	snprintf(FW.mode, sizeof FW.mode, "open");
	char *home = g_build_filename(g_get_home_dir(), ".rudolf-webkit", NULL);
	char *data = g_build_filename(home, "data", NULL), *cache = g_build_filename(home, "cache", NULL);
	WebKitWebsiteDataManager *mgr = webkit_website_data_manager_new("base-data-directory", data, "base-cache-directory", cache, NULL);
	/* 1.5.8: the desktop's web process frees what it can spare (decoded images, fonts, JavaScript's leftovers) from about
	   250 MB (conservative, 1/3 of the limit) and more from about 380 MB (strict, 1/2), checked every 15 s; WebKit's own
	   limit follows the computer's memory, so on a 4 GB laptop it began only past 1 GB. It is never ended for its size. */
	WebKitMemoryPressureSettings *mps = webkit_memory_pressure_settings_new();
	webkit_memory_pressure_settings_set_memory_limit(mps, 768);
	webkit_memory_pressure_settings_set_conservative_threshold(mps, 0.33);
	webkit_memory_pressure_settings_set_strict_threshold(mps, 0.5);
	webkit_memory_pressure_settings_set_kill_threshold(mps, 0);
	webkit_memory_pressure_settings_set_poll_interval(mps, 15);
	WebKitWebContext *ctx = WEBKIT_WEB_CONTEXT(g_object_new(WEBKIT_TYPE_WEB_CONTEXT, "website-data-manager", mgr, "memory-pressure-settings", mps, NULL));
	webkit_memory_pressure_settings_free(mps);
	webkit_web_context_set_cache_model(ctx, WEBKIT_CACHE_MODEL_DOCUMENT_VIEWER);   /* the least for caches: the page is local */
	g_signal_connect(ctx, "download-started", G_CALLBACK(on_download), NULL);   /* (1.6.1: the desktop page's own downloads: no dialog) */
	WebKitUserContentManager *ucm = webkit_user_content_manager_new();
	webkit_user_content_manager_register_script_message_handler(ucm, "rudolfShell");
	g_signal_connect(ucm, "script-message-received::rudolfShell", G_CALLBACK(on_desk_msg), NULL);
	if (DRAW == DRAW_SOFT) webkit_user_content_manager_add_style_sheet(ucm, webkit_user_style_sheet_new(LIGHT_CSS,
		WEBKIT_USER_CONTENT_INJECT_ALL_FRAMES, WEBKIT_USER_STYLE_LEVEL_USER, NULL, NULL));
	/* (1.6.4, docs/plan-1.6.4.md Part 18, item 4: the Media Player's disc, as Chromium's desktop, started with
	   --autoplay-policy=no-user-gesture-required, plays it) WebKitGTK's own autoplay policy, apart from the setting
	   media-playback-requires-user-gesture: without it a sound that starts after the click's moment (an audio CD's next track,
	   a DVD's title once rudolfd has made its link) is refused (NotAllowedError) on Lite and Native only */
#if WEBKIT_CHECK_VERSION(2, 30, 0)
	WebKitWebsitePolicies *wp = webkit_website_policies_new_with_policies("autoplay", WEBKIT_AUTOPLAY_ALLOW, NULL);
	desk = GTK_WIDGET(g_object_new(WEBKIT_TYPE_WEB_VIEW, "web-context", ctx, "user-content-manager", ucm, "website-policies", wp, NULL));
	g_object_unref(wp);
#else
	desk = GTK_WIDGET(g_object_new(WEBKIT_TYPE_WEB_VIEW, "web-context", ctx, "user-content-manager", ucm, NULL));
#endif
	g_signal_connect_after(desk, "draw", G_CALLBACK(view_flush), NULL);   /* (1.6.4, track Q: see view_flush) */
	WebKitSettings *s = webkit_web_view_get_settings(WEBKIT_WEB_VIEW(desk));
	g_object_set(s, "enable-javascript", TRUE, "javascript-can-access-clipboard", TRUE, "enable-webaudio", TRUE,
		"enable-media-stream", TRUE, "enable-webgl", TRUE, "enable-developer-extras", FALSE,
		"media-playback-requires-user-gesture", FALSE, "allow-file-access-from-file-urls", FALSE,
		"enable-page-cache", FALSE,   /* (1.5.8: the desktop never goes back to an earlier page: no back/forward cache) */
		"enable-write-console-messages-to-stdout", TRUE, NULL);
	webkit_settings_set_hardware_acceleration_policy(s, HWPOL);
#if WEBKIT_CHECK_VERSION(2, 42, 0)
	/* (1.6.3, as rudolf-native's windows: test findings N7, N8) navigator.storage.estimate(), which Chromium has: File Explorer's
	   status line and Settings › About say how much of its storage the page uses (WebKitGTK leaves the Storage API off) */
	{ WebKitFeatureList *fl = webkit_settings_get_all_features();
	  for (gsize i = 0; i < webkit_feature_list_get_length(fl); i++) { WebKitFeature *ft = webkit_feature_list_get(fl, i); const char *id = webkit_feature_get_identifier(ft);
		if (!strcmp(id, "StorageAPI") || !strcmp(id, "StorageAPIEstimate")) webkit_settings_set_feature_enabled(s, ft, TRUE); }
	  webkit_feature_list_unref(fl); }
#endif
	webrtc_on(s);
	g_signal_connect(desk, "permission-request", G_CALLBACK(on_permission), NULL);
	g_signal_connect(desk, "run-file-chooser", G_CALLBACK(on_file_chooser), NULL);   /* (1.6.1: the desktop's own file dialog) */
	g_signal_connect(desk, "decide-policy", G_CALLBACK(on_decide), NULL);
	g_signal_connect(desk, "web-process-terminated", G_CALLBACK(on_terminated), NULL);
	g_signal_connect(desk, "create", G_CALLBACK(on_create), NULL);
	g_signal_connect(desk, "load-changed", G_CALLBACK(on_desk_load), NULL);
	win = gtk_window_new(GTK_WINDOW_TOPLEVEL);
	gtk_window_set_decorated(GTK_WINDOW(win), FALSE); gtk_window_set_title(GTK_WINDOW(win), "Rudolf OS");
	overlay = gtk_overlay_new(); gtk_container_add(GTK_CONTAINER(win), overlay); gtk_container_add(GTK_CONTAINER(overlay), desk);
	if (w <= 0 || h <= 0) { GdkScreen *scr = gdk_screen_get_default(); w = gdk_screen_get_width(scr); h = gdk_screen_get_height(scr); }
	gtk_window_set_default_size(GTK_WINDOW(win), w, h); gtk_window_move(GTK_WINDOW(win), 0, 0); gtk_window_fullscreen(GTK_WINDOW(win));
	g_signal_connect(win, "destroy", G_CALLBACK(gtk_main_quit), NULL);
	webkit_web_view_load_uri(WEBKIT_WEB_VIEW(desk), url);
	gtk_widget_show_all(win);
	gtk_main();
	return 0;
}
