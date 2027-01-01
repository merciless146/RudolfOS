# For ppformat165_t.js (docs/plan-1.6.5.md Part 25, item 8), with python-pptx: make FILE writes a presentation with super- and subscripts as
# PowerPoint does; see FILE prints every run of one: [slide, text, font, size, bold, italic, underlined, struck, baseline, colour, highlight].
import sys, json
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.oxml.ns import qn
def make(f):
    p = Presentation(); s = p.slides.add_slide(p.slide_layouts[6]); g = s.shapes.add_textbox(Inches(1), Inches(1), Inches(6), Inches(1)).text_frame.paragraphs[0]
    for t, b in (('H', None), ('2', '-25000'), ('O, x', None), ('2', '30000'), (' end', '0')):
        r = g.add_run(); r.text = t; r.font.size = Pt(32)
        if b: r._r.get_or_add_rPr().set('baseline', b)
    p.save(f)
def see(f):
    out = []
    for i, s in enumerate(Presentation(f).slides, 1):
        for r in s._element.iter(qn('a:r')):
            k = r.find(qn('a:rPr')); col = k.find(qn('a:solidFill') + '/' + qn('a:srgbClr')); hl = k.find(qn('a:highlight') + '/' + qn('a:srgbClr')); la = k.find(qn('a:latin'))
            out.append([i, r.find(qn('a:t')).text, la.get('typeface') if la is not None else '', int(k.get('sz', 0)) / 100, *(1 if k.get(a) in v else 0 for a, v in (('b', ('1',)), ('i', ('1',)), ('u', ('sng',)), ('strike', ('sngStrike',)))), k.get('baseline', ''), col.get('val') if col is not None else '', hl.get('val') if hl is not None else ''])
    print(json.dumps(out))
{'make': make, 'see': see}[sys.argv[1]](sys.argv[2])
