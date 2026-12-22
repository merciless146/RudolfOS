# a bare WebKitGTK 4.1 WebView (the library Native and Lite use), default settings
import sys, gi; gi.require_version('Gtk', '3.0'); gi.require_version('WebKit2', '4.1')
from gi.repository import Gtk, WebKit2, GLib
w = Gtk.Window(); w.set_default_size(800, 600); v = WebKit2.WebView(); w.add(v)
def perm(view, req): print("permission-request", type(req).__name__, flush=True); req.allow(); return True
v.connect('permission-request', perm); v.load_uri(sys.argv[1]); w.show_all(); w.present()
GLib.timeout_add(int(sys.argv[2]), Gtk.main_quit); Gtk.main()
