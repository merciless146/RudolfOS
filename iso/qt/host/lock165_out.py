# 1.6.5 (docs/plan-1.6.5.md Part 11): a copy of rudolf-native.c with the lock screen's guards taken out, for lock165-check.yml: lock165_t.sh must
# notice each.   python3 lock165_out.py rudolf-native.c COPY.c [keys]        GPL-2.0-or-later.
import sys
t = open(sys.argv[1], encoding='utf-8').read()
def out(a, b):
    global t
    if t.count(a) != 1: sys.exit('lock165_out.py: not there once: ' + a)
    t = t.replace(a, b)
if len(sys.argv) > 3 and sys.argv[3] == 'keys':
    out('	if (xid_of(SIGN)) XSetInputFocus(', '	if (0) XSetInputFocus(')   # the keyboard at once (21): alone, as the drawing before it is what makes it late
else:
    out('static void lock_ends(void) { wsa_gone(); ', 'static void lock_ends(void) { ')   # the workspaces' previews (23), with the next
    out('return LOCKED || LOCK_WAIT || (SIGN && gtk_widget_get_visible(SIGN)); }', 'return 0; }')   # windows, the keyboard, what is put under (1, 4, 5, 7, 8, 9, 10, 13)
    out('if (lock || MAG_SELF) { lock_drawn();', 'if (lock || MAG_SELF) {')   # what is on the screen as it goes to sleep (15, 16)
    out('	mon_cover_tick(NULL); wm_restack();', '	wm_restack();')   # the second monitor (20)
open(sys.argv[2], 'w', encoding='utf-8').write(t)
