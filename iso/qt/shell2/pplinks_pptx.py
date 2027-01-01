# For pplinks165_t.js (docs/plan-1.6.5.md Part 25, item 7), with python-pptx: make FILE writes a presentation with PowerPoint's kinds of
# links; see FILE prints the links of one as python-pptx and the XML have them.
import sys, json
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.oxml.ns import qn
from pptx.opc.constants import RELATIONSHIP_TYPE as RT
from lxml import etree
A = 'http://schemas.openxmlformats.org/drawingml/2006/main'; R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
def click(parent, rid='', action=None, tip=None, first=False):
    h = etree.SubElement(parent, '{%s}hlinkClick' % A); h.set('{%s}id' % R, rid)
    if action: h.set('action', action)
    if tip: h.set('tooltip', tip)
    return h
def make(f):
    p = Presentation(); b = p.slide_layouts[6]; s = [p.slides.add_slide(b) for _ in range(3)]
    def box(sl, x, y, *runs):
        t = sl.shapes.add_textbox(Inches(x), Inches(y), Inches(4), Inches(.6)); g = t.text_frame.paragraphs[0]
        for r in runs: n = g.add_run(); n.text = r[0]; yield_ = r[1] and r[1](n)
        return t
    def addr(u, tip=None):
        def go(n):
            n.hyperlink.address = u
            if tip: n._r.rPr.find(qn('a:hlinkClick')).set('tooltip', tip)
        return go
    def bold(f):
        def go(n): n.font.bold = True; f(n)
        return go
    u = 'https://example.org/a?x=1&y=%22two%22#part-3'
    box(s[0], .3, .2, ('See ', None), ('the ', addr(u, 'A "tip" & more')), ('site', bold(addr(u, 'A "tip" & more'))), (' now', None))
    box(s[0], .3, .9, ('mail', addr('mailto:ann@example.org?subject=Pears%20%26%20plums')))
    box(s[0], .3, 1.6, ('js', addr('javascript:alert(1)')), (' ', None), ('odd', addr('https://bank.example@evil.example/')), (' ', None), ('share', addr('file://server/x.docx')))
    q = s[0].shapes.add_shape(5, Inches(5), Inches(.2), Inches(2), Inches(1)); q.text_frame.text = 'to three'; q.click_action.target_slide = s[2]
    def act(x, y, name, action, rid=''):
        o = s[1].shapes.add_shape(1, Inches(x), Inches(y), Inches(1.5), Inches(.7)); o.text_frame.text = name; click(o._element.nvSpPr.cNvPr, rid, action)
    for i, j in enumerate(['nextslide', 'previousslide', 'firstslide', 'lastslide', 'lastslideviewed', 'endshow']): act(.2 + (i % 3) * 2, .2 + (i // 3), j, 'ppaction://hlinkshowjump?jump=' + j)
    act(.2, 2.4, 'program', 'ppaction://program', s[1].part.relate_to('file:///C:/Windows/calc.exe', RT.HYPERLINK, is_external=True)); act(2.2, 2.4, 'macro', 'ppaction://macro?name=Evil')
    act(4.2, 2.4, 'file', 'ppaction://hlinkfile', s[1].part.relate_to('Notes%20one.docx', RT.HYPERLINK, is_external=True))
    hot = s[1].shapes.add_textbox(Inches(7), Inches(.2), Inches(1), Inches(1)); hot.click_action.hyperlink.address = 'https://example.org/hot'; hot._element.remove(hot._element.txBody)   # (nothing to be seen, no text at all: a hot spot)
    t = s[2].shapes.add_table(2, 2, Inches(.3), Inches(2), Inches(6), Inches(1)).table; t.cell(0, 0).text = 'Head'
    g = t.cell(1, 1).text_frame.paragraphs[0]; r = g.add_run(); r.text = 'go '; r = g.add_run(); r.text = 'there'; r.hyperlink.address = 'https://example.org/cell'
    p.save(f)
def see(f):
    out = []
    for i, s in enumerate(Presentation(f).slides, 1):
        ids = {r.rId: (r.target_ref if r.is_external else r.target_part.partname.split('/')[-1]) for r in s.part.rels.values()}
        for h in s._element.iter('{%s}hlinkClick' % A):
            up = h.getparent(); words = up.tag.endswith('rPr')
            out.append([i, up.getparent().find(qn('a:t')).text if words else 'object', ids.get(h.get('{%s}id' % R), ''), (h.get('action') or '').replace('ppaction://', ''), h.get('tooltip') or '', any(x.get('val') == 'tx' for x in h.iter() if x.tag.endswith('hlinkClr'))])
    print(json.dumps(out))
{'make': make, 'see': see}[sys.argv[1]](sys.argv[2])
