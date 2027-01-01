/* Rudolf OS 1.6.5: what an app's window on the native desktop saves and opens (part of rudolf-native.c). GPL-2.0-or-later
 *
 * The owner's Asus, 2027-01-01: Sequencer (an App Store app) saved a song nobody could find, and opened it through a white window that is not
 * Rudolf OS's. Nothing here said where a page's download goes nor who answers its <input type=file>, so WebKitGTK did both itself: the
 * download into the home of the user the desktop runs as, which is no account's, and GTK's own file dialog, which shows that same home.
 * Now as on the other two desktops: a download goes where every one goes (/run/rudolf/dl/.incoming, as NAME.crdownload until it is whole;
 * the desktop checks it and files it into the account's Downloads, dl27.js; most of what an app saves never gets here: appsave165.js), and a file is chosen in File Explorer (linux26.js
 * __nativeFiles, then xpick63.js), which hands back only real files in the account's own folders. */
#define NF_IN "/run/rudolf/dl/.incoming"
static const char *nf_in(void) { const char *t = getenv("RUDOLF_NATIVE_INCOMING"); return t && *t && getenv("RUDOLF_NATIVE_STATE") ? t : NF_IN; }   /* (the tests' own) */
static gboolean nf_dest(WebKitDownload *dl, gchar *sug, gpointer d)
{
	(void)d; char *bn = g_path_get_basename(sug && *sug ? sug : "download"), *base = g_strconcat(g_object_get_data(G_OBJECT(dl), "rudolf-app") ? "app~" : "", bn, NULL); g_free(bn); for (char *c = base; *c; c++) if (*c == '/' || (unsigned char)*c < 0x20) *c = '_';
	if (!strcmp(base, ".") || !strcmp(base, "..") || !strcmp(base, "app~.") || !strcmp(base, "app~..")) { g_free(base); base = g_strdup("download"); }
	g_mkdir_with_parents(nf_in(), 0700); char *fin = g_build_filename(nf_in(), base, NULL), *part = g_strconcat(fin, ".crdownload", NULL);
	for (int n = 1; n < 1000 && (g_file_test(fin, G_FILE_TEST_EXISTS) || g_file_test(part, G_FILE_TEST_EXISTS)); n++) { g_free(fin); g_free(part); const int ap = !strncmp(base, "app~", 4); char *nb = g_strdup_printf("%s%d-%s", ap ? "app~" : "", n, base + (ap ? 4 : 0)); fin = g_build_filename(nf_in(), nb, NULL); part = g_strconcat(fin, ".crdownload", NULL); g_free(nb); }
	char *uri = g_filename_to_uri(part, NULL, NULL); webkit_download_set_destination(dl, uri); g_free(uri); g_free(base);
	g_object_set_data_full(G_OBJECT(dl), "rudolf-final", fin, g_free); g_object_set_data_full(G_OBJECT(dl), "rudolf-part", part, g_free); return TRUE;
}
static void nf_done(WebKitDownload *dl, gpointer d)
{
	(void)d; const char *p = g_object_get_data(G_OBJECT(dl), "rudolf-part"), *f = g_object_get_data(G_OBJECT(dl), "rudolf-final");
	if (p && f && !g_object_get_data(G_OBJECT(dl), "rudolf-failed") && rename(p, f)) { fprintf(stderr, "rudolf-native: a download could not be finished: %s\n", strerror(errno)); return; }
	/* (an app's own window files what it downloaded: Oracle's page, which files every other one, may not be open; appsave165.js __nativeSaved) */
	WebKitWebView *v = webkit_download_get_web_view(dl);
	if (p && f && v && g_object_get_data(G_OBJECT(dl), "rudolf-app") && !g_object_get_data(G_OBJECT(dl), "rudolf-failed")) {
		char *b = g_path_get_basename(f); GString *j = g_string_new("window.__nativeSaved&&window.__nativeSaved("); json_esc(j, b); g_string_append(j, "),0");
		webkit_web_view_evaluate_javascript(v, j->str, -1, NULL, NULL, NULL, NULL, NULL); g_string_free(j, TRUE); g_free(b);
	}
}
static void nf_fail(WebKitDownload *dl, GError *e, gpointer d)
{
	(void)d; fprintf(stderr, "rudolf-native: a download failed: %s\n", e ? e->message : "?"); g_object_set_data(G_OBJECT(dl), "rudolf-failed", GINT_TO_POINTER(1)); const char *p = g_object_get_data(G_OBJECT(dl), "rudolf-part"); if (p) unlink(p);
}
static void nf_download(WebKitWebContext *c, WebKitDownload *dl, gpointer d)
{
	(void)c; (void)d; WebKitWebView *v = webkit_download_get_web_view(dl); for (GList *l = WINS; v && l; l = l->next) { AppWin *a = l->data; if (a->view == GTK_WIDGET(v) && strcmp(a->k, "browser")) g_object_set_data(G_OBJECT(dl), "rudolf-app", GINT_TO_POINTER(1)); }
	g_signal_connect(dl, "decide-destination", G_CALLBACK(nf_dest), NULL); g_signal_connect(dl, "finished", G_CALLBACK(nf_done), NULL); g_signal_connect(dl, "failed", G_CALLBACK(nf_fail), NULL);
}
/* an <input type=file>: asked of the window's own page, one at a time (a new one cancels the one before, and so does the window's end: WebKit cancels a request let go unanswered) */
static int NF_N;
static void nf_asked(GObject *o, GAsyncResult *res, gpointer d)   /* (a page that cannot ask, not loaded yet or not Rudolf's: cancelled, never GTK's dialog) */
{
	JSCValue *v = webkit_web_view_evaluate_javascript_finish(WEBKIT_WEB_VIEW(o), res, NULL); const int ok = v && jsc_value_is_boolean(v) && jsc_value_to_boolean(v); if (v) g_object_unref(v);
	WebKitFileChooserRequest *rq = g_object_get_data(o, "rudolf-fc"); if (!ok && rq && GPOINTER_TO_INT(g_object_get_data(o, "rudolf-fcn")) == GPOINTER_TO_INT(d)) { webkit_file_chooser_request_cancel(rq); g_object_set_data(o, "rudolf-fc", NULL); }
}
static gboolean nf_choose(WebKitWebView *v, WebKitFileChooserRequest *rq, gpointer d)
{
	(void)d; const int id = ++NF_N; g_object_set_data_full(G_OBJECT(v), "rudolf-fc", g_object_ref(rq), g_object_unref); g_object_set_data(G_OBJECT(v), "rudolf-fcn", GINT_TO_POINTER(id));
	GString *j = g_string_new(NULL); g_string_printf(j, "!!(window.__nativeFiles&&(window.__nativeFiles({fid:%d,multiple:%s,accept:[", id, webkit_file_chooser_request_get_select_multiple(rq) ? "true" : "false");
	const gchar *const *mt = webkit_file_chooser_request_get_mime_types(rq); for (int i = 0; mt && mt[i] && i < 32; i++) { if (i) g_string_append_c(j, ','); json_esc(j, mt[i]); }
	g_string_append(j, "]}),true))"); webkit_web_view_evaluate_javascript(v, j->str, -1, NULL, NULL, NULL, nf_asked, GINT_TO_POINTER(id)); g_string_free(j, TRUE); return TRUE;
}
/* the page's answer: {op: files, fid, paths: [...]}; none: cancelled. Only plain files below the folders an account has on the disk */
static int nf_ok(const char *s)
{
	if (strncmp(s, "/home/rudolf/", 13) || s[13] == '.' || strstr(s, "/../") || strlen(s) > 4096) return 0; const size_t n = strlen(s); if (n > 3 && !strcmp(s + n - 3, "/..")) return 0;
	struct stat st; return !stat(s, &st) && S_ISREG(st.st_mode) && !access(s, R_OK);
}
static void nf_answer(AppWin *a, JSCValue *m)
{
	GObject *o = a->view ? G_OBJECT(a->view) : NULL; WebKitFileChooserRequest *rq = o ? g_object_get_data(o, "rudolf-fc") : NULL; JSCValue *f = jsc_value_object_get_property(m, "fid"); const int id = f && jsc_value_is_number(f) ? jsc_value_to_int32(f) : 0; if (f) g_object_unref(f);
	if (!rq || id != GPOINTER_TO_INT(g_object_get_data(o, "rudolf-fcn"))) return;
	JSCValue *l = jsc_value_object_get_property(m, "paths"); GPtrArray *p = g_ptr_array_new_with_free_func(g_free);
	for (guint i = 0; l && jsc_value_is_array(l) && i < 256; i++) { JSCValue *x = jsc_value_object_get_property_at_index(l, i); const int s = x && jsc_value_is_string(x); char *t = s ? jsc_value_to_string(x) : NULL; if (x) g_object_unref(x); if (!s) break; if (nf_ok(t)) g_ptr_array_add(p, t); else { fprintf(stderr, "rudolf-native: a chosen file could not be handed over\n"); g_free(t); } }
	if (l) g_object_unref(l);
	if (p->len && !webkit_file_chooser_request_get_select_multiple(rq)) g_ptr_array_set_size(p, 1);
	if (p->len) { g_ptr_array_add(p, NULL); webkit_file_chooser_request_select_files(rq, (const gchar *const *)p->pdata); } else webkit_file_chooser_request_cancel(rq);
	g_ptr_array_free(p, TRUE); g_object_set_data(o, "rudolf-fc", NULL);
}
