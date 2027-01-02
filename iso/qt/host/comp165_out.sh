#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 11): comp165_t.sh, comp165full_t.sh, comp165pop_t.sh, comp165shadow_t.sh, comp165ov_t.sh, comp165mag_t.sh, comp165deep_t.sh, comp165tr_t.sh, comp165lp_t.sh and comp165hold_t.sh shown to notice: guards of native-comp.inc taken out of a copy of this tree's sources, and the
# checks that must then fail do. Some copies, so that nothing taken out hides another.   sh comp165_out.sh [1|2|3|4|5|6|7|8|9|10|11]   (3: comp165full_t.sh, 4: comp165pop_t.sh, 5: comp165shadow_t.sh, 6: comp165ov_t.sh, 7: comp165mag_t.sh, 8: comp165deep_t.sh, 9: comp165tr_t.sh, 10: comp165lp_t.sh, 11: comp165hold_t.sh)   GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/comp165out.XXXXXX) || exit 1; trap 'rm -rf "${T:?}"' EXIT; R=0
out() {
	n=$1; shift; t=comp165_t.sh; [ $n -lt 3 ] || t=comp165full_t.sh; [ $n -lt 5 ] || t=comp165pop_t.sh; [ $n -lt 7 ] || t=comp165shadow_t.sh; [ $n -lt 9 ] || t=comp165ov_t.sh; [ $n -lt 11 ] || t=comp165mag_t.sh; [ $n -lt 13 ] || t=comp165deep_t.sh; [ $n -lt 15 ] || t=comp165tr_t.sh; [ $n -lt 17 ] || t=comp165lp_t.sh; [ $n -lt 19 ] || t=comp165tr_t.sh; [ $n -lt 20 ] || t=comp165hold_t.sh; mkdir $T/$n && cp -r $HERE/../../sys $T/$n/ && python3 - $T/$n/sys/native-comp.inc $n <<'PY' || { echo "FAIL $n: a guard is not where it was"; R=1; return; }
import sys
p, n = sys.argv[1:]; s = open(p).read()
def out(a, b):
    global s
    if s.count(a) != 1: sys.exit(f'{s.count(a)} times: {a}')
    s = s.replace(a, b)
def slow():   # (ten times as slow in this copy: that the lock comes in the middle of it is then no chance)
    q = p.replace('native-comp.inc', 'litepoint.h'); t = open(q).read()
    if t.count('{ "slow", .65 }') != 1: sys.exit('the speeds are not where they were')
    open(q, 'w').write(t.replace('{ "slow", .65 }', '{ "slow", .1 }'))
if n == '1':
    out('{ if (!NLOCK) return 1; if (p->ghost) return 0; for (int i = 0; i < NLN; i++)', '{ return 1; for (int i = 0; i < NLN; i++)')     # the list, while locked
    out('if (e && r && e[8]) {', 'if (0) {')                                                                      # a window's own shape
    out('p->argb ? CAIRO_OPERATOR_OVER : CAIRO_OPERATOR_SOURCE', 'CAIRO_OPERATOR_SOURCE')                         # a see-through window mixed
    out('if (nc_shown(o) && (!o->argb || nc_thumbs(o)))', 'if (0)')                                                                 # nothing painted for what is hidden
    out('if (other) {', 'if (0) {')                                                                               # another compositor's name
elif n == '3':
    out("|| (c->app && !strcmp(c->app->k, \"do-saver\"))) continue;\n\t\tint k", ") continue;\n\t\tint k")            # the screen saver too
    out('if (own && !q->argb) for', 'if (1) for'); out('return ok && area <= (long)m.width * m.height / 4;', 'return ok;')   # whatever lies over it
elif n == '5':
    out('int lk = nc_said(), held = nc_held();', 'int lk = nc_said(), held = 0;')                                  # one pop-up for another: painted between
    out('on = v && CS_ON && CG_SH->took && !(over && NC_NF && !MAG_ON);', 'on = v && CS_ON && CG_SH->took;')                 # over a game too
elif n == '6':
    out('if (comp_up(MENU)) menu_hide(); if (comp_up(CMWIN)) cm_close(); if (comp_up(FLWIN)) fl_close();', '')     # they stay when it has ended
    out('if (k && !NC_AGAIN) g_timeout_add', 'if (0) g_timeout_add')                                              # and a dialog does not come again
elif n == '7':
    out('cairo_region_t *w = nc_solid(o);', 'cairo_region_t *w = nc_reg(o);')                                     # what is behind a round corner is taken for hidden
    out('if (s) { cairo_region_union(DIRT, s); cairo_region_destroy(s); }', 'if (s) cairo_region_destroy(s);')   # a shadow is not painted away when its window goes
elif n == '8':
    out('&& nc_whole_win(p) ? k : 0; }', '&& nc_whole_win(p) ? 0 : 0; }')                                         # square corners
    out('cairo_region_intersect_rectangle(g, &m); if (p->cut)', '(void)m; if (p->cut)')                              # on the next monitor too
elif n == '9':
    out('cairo_region_destroy(own); nc_dirt_thumbs(p, g);', 'cairo_region_destroy(own);')                         # what changes in a window is not painted in its small picture
    out('if (!cairo_region_is_empty(g) && (!ok ||', 'if (0 && (!ok ||')                                           # nothing where a window has gone
    out('while (s < .5 && n < 4)', 'while (0)')                                                                   # points left out, instead of halved
elif n == '10':
    out('ov_plain();', '')                                                                                        # the overview is not drawn by the desktop once the compositor has ended
    out('cairo_region_subtract(a, low); cairo_region_intersect(b, low);', '')                                     # round corners cut twice
    out('nc_dirt_thumbs(p, NULL);', '')                                                                           # one that closes stays there
elif n == '11':
    out('if (NLOCK || NMG.z || !p', 'if (NLOCK || !p')                                                          # a full-screen window drawn straight, beside the magnifier
    out('cairo_region_subtract(NLEFT, g); cairo_region_destroy(g);', 'cairo_region_destroy(g); cairo_region_destroy(NLEFT); NLEFT = cairo_region_create();')   # what changed out of sight forgotten
elif n == '12':
    out('if (MAG_ON && !MAG_SELF) mag_self(1);', '')                                                              # nobody magnifies once the compositor has ended
    out('if (NMOVE) { NMOVE = 0; nc_follow(1); }', 'NMOVE = 0;')                                                  # the pointer's moves not asked for
elif n == '13':
    out('p->deep && !p->argb && NSOLID.id ?', '0 ?')                                                              # what a program says of see-through is taken in where a frame's picture is mixed
    out("wa->depth == 32 && wa->class == InputOutput ? wa->visual : NULL", "0 ? wa->visual : NULL")                # its frame of 24 bits
elif n == '14':
    out('unsigned a = p->deep && !(p->sh & 16);', 'unsigned a = p->deep;')                                        # a frame of 32 bits is as see-through as a menu
elif n == '15':
    out('nc_hold_reg(p); nc_keep(p); p->map = 0;', 'nc_hold_reg(p); p->map = 0;')                                         # the last picture of what closes is not kept
    out('else if (end) gone = nc_closes(r) || (r->kind == LP_MIN && !r->back);', 'else if (end) gone = 0;')          # minimized, and seen once more
    out('LPR[i].by) lp_finish(&LPR[i]);', '0) lp_finish(&LPR[i]);')                                     # the compositor's end does not end them
elif n == '16':
    out('if (LP_PRE) {', 'if (0) {')                                                                              # a window is seen before its opening begins
    out('XSetWindowBackgroundPixmap(DPY, f, None); if (clip)', 'if (clip)'); out('Client *c = l->data; XSetWindowBackgroundPixmap(DPY, c->frame, None);', 'Client *c = l->data;')   # what a program leaves behind is black
elif n == '17':
    out('if (!NLIN || NLOCK) return;', 'if (!NLIN) return;'); out('i < NRN.n && !NLOCK; i++', 'i < NRN.n; i++'); out('const NcRun *r = NLOCK ? NULL : nc_run_of(p);', 'const NcRun *r = nc_run_of(p);')   # its light while locked too
    out('nc_light_reg(DIRT); NLIN = 0;', 'NLIN = 0;')                                                              # what it lit is not painted over
    slow()
elif n == '18':
    out('cairo_region_xor(a, b); cairo_region_union(DIRT, a);', '')                                              # what comes or goes of a window is not painted
    out('|| nc_lit(&m)) return 0;', ') return 0;')                                                               # a full-screen window stays drawn straight under its light
elif n == '19':
    out('if (p->ghost) return 0;', 'if (p->ghost) return 1;'); out('const NcRun *r = NLOCK ? NULL : nc_run_of(p);', 'const NcRun *r = nc_run_of(p);')   # while locked too (by itself: what 16 leaves behind is black, as the lock is)
    slow()
elif n == '20':
    out('if (NKON) { cairo_rectangle_int_t r = { NKP.in.x', 'if (0) { cairo_rectangle_int_t r = { NKP.in.x')   # its monitor does not stay as it is while the program draws
    out('if (t < NC_HOLD_MS) { NHLATE = l; return NC_HOLD_MS - (int)t; } NHLATE = 1;', 'if (t < NC_HOLD_MS) { NHLATE = l; return NC_HOLD_MS - (int)t; }')   # nor the place of a pop-up, once the whole screen has waited
    out('o = NRG.t0 && t < 1 ? nc_ring_at(fmax(t, 0)) : 0;', 'o = NRG.t0 && t < 1;')   # the alert does not fade
elif n == '21':
    out('(NC_NF && !MAG_ON)) return 0; cairo_surface_t', '0) return 0; cairo_surface_t')   # the ring painted over a game too, which is then taken back
    out('if (st && !comp_waits(NC_SIZE_ACK)) { comp_kept(); return 0; }', '(void)st;'); out('NKNEW = 1; NKON = 0; }', 'NKNEW = 1; NKON = 0; usleep(30000); }')   # a window drawn straight is not waited for before it changes (the compositor 30 ms late, as on a busy computer: else it is a matter of luck)
elif n == '22':
    out('if (NLOCK || (!NKON && !NHLATE)) return;', 'if (!NKON && !NHLATE) return;'); out('if (NLOCK) { NKP.win = 0; NKON = NKNEW = NHLATE = 0; }', ''); out('NC_LK = 1; NC_KP.win = 0;', 'NC_LK = 1;'); out('nc_compose(); cairo_region_destroy(NLEFT);', 'nc_freeze(); nc_compose(); cairo_region_destroy(NLEFT);')   # what stays as it is stays so at the lock too
elif n == '4':
    out('nc_let_go(p); NC_REQ(X_COMP, 3, p->id, 1); p->direct = 1;', 'nc_let_go(p); p->direct = 1;')              # left out, and not given back to the X server
    out('if (p->dmg) NC_REQ(X_DMG, 2, p->dmg); p->dmg = 0; p->hurt = 0;', '')                                     # its changes still told
else:
    out('if (e->response_type & 0x80) return;', 'e->response_type &= 0x7f;')                                      # events any program can make up
    out('#define NC_LOCK_MS 500 ', '#define NC_LOCK_MS 20000 ')                                                   # the lock does not wait for a stuck one
open(p, 'w').write(s)
PY
	COMP165_CFLAGS=-w COMP165_SYS=$T/$n/sys sh $HERE/$t > $T/o 2>&1; cut -c1-200 $T/o | grep '^FAIL'
	for c in "$@"; do if grep -q "^FAIL $c\." $T/o; then echo "PASS without the guards of $n: check $c fails"; else echo "FAIL without the guards of $n: check $c does not notice"; R=1; fi; done
}
w=$1; want() { [ -z "$w" ] || [ "$w" = $1 ]; }
! want 1 || out 1 3 8 11 15 24
! want 2 || out 2 16 19
! want 3 || { out 3 4 10 15; out 4 1; }
! want 4 || { out 5 5 6 12; out 6 8 9 11; }
! want 5 || { out 7 6 7 9; out 8 2 3 14 $([ "$(id -u)" = 0 ] && [ -f /usr/lib/xorg/modules/drivers/dummy_drv.so ] && echo 15); }
! want 6 || { out 9 2 4 7 11; out 10 13 14; }
! want 7 || { out 11 7 10; out 12 2 3 5 12; }
! want 8 || { out 13 2 5 10; out 14 3 4 9; }
! want 9 || { out 15 4 9; out 16 1 4; out 19 12; }
! want 10 || { out 17 5 7 13; out 18 3 4 9 14; }
! want 11 || { out 20 1 4 5 10 13 14; out 21 1 4 12; out 22 8; }
exit $R
