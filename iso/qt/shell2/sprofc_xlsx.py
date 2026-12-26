#!/usr/bin/env python3
"""1.6.5 (docs/plan-1.6.5.md Part 17, item 1c): made-up .xlsx files with charts for sprofc_t.js, and what other readers see.
   sprofc_xlsx.py make DIR     charts.xlsx (XlsxWriter: the 7 kinds, and what SpreadsheetPro does not draw), odd.xlsx (a chart
                               of a pivot table, one with a picture in it and shapes on it, one with Excel's style parts, a name
                               and another workbook as its data), pyxl.xlsx (openpyxl's own way of writing one)
   sprofc_xlsx.py see FILE     each sheet's charts as the XML has them: place, kind, references, saved values, title
   sprofc_xlsx.py lo FILE      what LibreOffice reads: each chart's kind, ranges and the values it works out for them
   sprofc_xlsx.py xsd FILE DIR each part checked against ECMA-376's schemas in DIR (not in the workflow: they are not ours to ship)"""
import base64, json, os, re, subprocess, sys, tempfile, zipfile
from lxml import etree
C = 'http://schemas.openxmlformats.org/drawingml/2006/chart'
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
P = 'http://schemas.openxmlformats.org/package/2006/relationships'
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')
HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
ROWS = [('Jan', 5, 40, 1.5), ('Feb', 7, 30, 2.5), ('Mar', 3, 55, 3), ('Apr', 9, 20, 4.5), ('May', 6, 35, 7)]


def edit(path, change=(), add=()):
    z = zipfile.ZipFile(path); parts = {n: z.read(n) for n in z.namelist()}; z.close()
    for n, a, b in change:
        assert a.encode() in parts[n], (n, a); parts[n] = parts[n].replace(a.encode(), b.encode(), 1)
    parts.update({n: t if isinstance(t, bytes) else t.encode() for n, t in add})
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as o:
        for n, t in parts.items(): o.writestr(n, t)


def data(s):
    for c, t in enumerate(('Month', 'Sold', 'Made', 'Rate')): s.write(0, c, t)
    for r, row in enumerate(ROWS): s.write_row(r + 1, 0, row)
    s.write('F1', 'Title <from> a cell')


def make(d):
    import xlsxwriter as xw
    wb = xw.Workbook(os.path.join(d, 'charts.xlsx')); s = wb.add_worksheet('Data'); g = wb.add_worksheet("Bob's charts"); data(s)
    s.set_column(6, 6, 30); s.set_row(9, 40)
    ser = lambda col, name=True, **k: dict({'categories': "=Data!$A$2:$A$6", 'values': '=Data!$%s$2:$%s$6' % (col, col)}, **({'name': '=Data!$%s$1' % col} if name else {}), **k)
    def add(ws, at, kind, series, title=None, opt=None, **k):
        c = wb.add_chart(dict({'type': kind}, **k))
        for q in series: c.add_series(q)
        if title: c.set_title({'name': title})
        for f, a in (opt or {}).items(): getattr(c, f)(a)
        ws.insert_chart(at, c, {'x_offset': 7, 'y_offset': 3}); return c
    # the seven kinds, on the sheet of the data. Column: columns B and D only, which are no single range
    add(s, 'H2', 'column', [ser('B', fill={'color': '#C00000'}), ser('D')], 'Sold & rate', {'set_x_axis': {'name': 'When'}, 'set_y_axis': {'name': 'How <many>'}})
    add(s, 'P2', 'bar', [ser('B'), ser('C')], '=Data!$F$1'); add(s, 'H18', 'line', [ser('B', line={'color': '#00B050'}), ser('C')], None, {'set_legend': {'none': True}})
    add(s, 'P18', 'area', [ser('C')]); add(s, 'H34', 'pie', [ser('B', points=[{'fill': {'color': '#112233'}}, None, {'fill': {'color': '#AABBCC'}}])], 'Share'); add(s, 'P34', 'doughnut', [ser('C')], 'Ring')
    add(s, 'H50', 'scatter', [{'name': 'A', 'categories': '=Data!$B$2:$B$6', 'values': '=Data!$C$2:$C$6'}, {'name': 'B', 'categories': '=Data!$D$2:$D$6', 'values': '=Data!$C$2:$C$6'}], 'Two x')
    # on another sheet: what is drawn simply or not at all, and stays in the file
    add(g, 'B2', 'column', [ser('B'), ser('C')], 'Stacked', subtype='stacked'); add(g, 'J2', 'radar', [ser('B')], 'Round')
    c = add(g, 'B18', 'column', [ser('C', trendline={'type': 'linear'})], 'Both', {'set_y_axis': {'min': 10, 'max': 60}}); l = wb.add_chart({'type': 'line'}); l.add_series(ser('D', y2_axis=True)); c.combine(l)
    add(g, 'J18', 'column', [{'values': '=(Data!$B$2:$B$3,Data!$B$5:$B$6)', 'categories': '=(Data!$A$2:$A$3,Data!$A$5:$A$6)', 'name': 'In two pieces'}]); wb.close()

    f = os.path.join(d, 'odd.xlsx'); wb = xw.Workbook(f); s = wb.add_worksheet('Data'); data(s); wb.define_name('Sales', '=Data!$B$2:$B$6')
    add(s, 'H2', 'column', [ser('B')], 'Pivot'); add(s, 'P2', 'column', [ser('B')], 'Picture'); add(s, 'H18', 'column', [ser('B')], 'Style'); add(s, 'P18', 'column', [ser('B')], 'Name')
    add(s, 'H34', 'column', [ser('B')], 'Elsewhere'); wb.close(); z = zipfile.ZipFile(f); ct = z.read('[Content_Types].xml').decode(); z.close()
    rel = lambda *l: HEAD + '<Relationships xmlns="%s">%s</Relationships>' % (P, ''.join('<Relationship Id="%s" Type="%s" Target="%s"/>' % x for x in l)); ch = 'xl/charts/chart%d.xml'; ms = 'http://schemas.microsoft.com/office/2011/relationships/'
    edit(f, [(ch % 1, '<c:chart>', '<c:pivotSource><c:name>[odd.xlsx]Data!PivotTable1</c:name><c:fmtId val="0"/></c:pivotSource><c:chart>'),
             (ch % 2, '</c:tx><c:cat>', '</c:tx><c:spPr><a:blipFill xmlns:r="%s"><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></a:blipFill></c:spPr><c:cat>' % R),
             (ch % 2, '</c:chartSpace>', '<c:userShapes xmlns:r="%s" r:id="rId2"/></c:chartSpace>' % R),
             (ch % 4, '<c:f>Data!$B$2:$B$6</c:f>', '<c:f>[0]!Sales</c:f>'), (ch % 5, '<c:f>Data!$B$2:$B$6</c:f>', '<c:f>[1]Prices!$A$1:$A$5</c:f>'),
             ('[Content_Types].xml', '</Types>', '<Default Extension="png" ContentType="image/png"/><Override PartName="/xl/charts/style1.xml" ContentType="application/vnd.ms-office.chartstyle+xml"/><Override PartName="/xl/charts/colors1.xml" ContentType="application/vnd.ms-office.chartcolorstyle+xml"/><Override PartName="/xl/drawings/drawing2.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chartshapes+xml"/></Types>')],
         [('xl/media/image1.png', PNG), ('xl/drawings/drawing2.xml', HEAD + '<c:userShapes xmlns:c="%s"/>' % C), ('xl/charts/_rels/chart2.xml.rels', rel(('rId1', R + '/image', '../media/image1.png'), ('rId2', R + '/chartUserShapes', '../drawings/drawing2.xml'))),
          ('xl/charts/_rels/chart3.xml.rels', rel(('rId1', ms + 'chartStyle', 'style1.xml'), ('rId2', ms + 'chartColorStyle', 'colors1.xml'))),
          ('xl/charts/style1.xml', HEAD + '<cs:chartStyle xmlns:cs="http://schemas.microsoft.com/office/drawing/2012/chartStyle" id="201"/>'), ('xl/charts/colors1.xml', HEAD + '<cs:colorStyle xmlns:cs="http://schemas.microsoft.com/office/drawing/2012/chartStyle" meth="cycle" id="10"/>')])

    import openpyxl
    from openpyxl.chart import BarChart, Reference
    wb = openpyxl.Workbook(); s = wb.active; s.title = 'Q1'; s.append(['Month', 'Sold', 'Made'])
    for a in ROWS: s.append(a[:3])
    c = BarChart(); c.title = 'By openpyxl'; c.add_data(Reference(s, min_col=2, max_col=3, min_row=1, max_row=6), titles_from_data=True); c.set_categories(Reference(s, min_col=1, min_row=2, max_row=6)); s.add_chart(c, 'F3'); wb.save(os.path.join(d, 'pyxl.xlsx'))


def rels(z, p):
    n = re.sub(r'([^/]+)$', r'_rels/\1.rels', p)
    if n not in z.namelist(): return {}
    return {r.get('Id'): (r.get('Type').split('/')[-1], os.path.normpath(os.path.join(os.path.dirname(p), r.get('Target'))) if not r.get('Target').startswith('/') else r.get('Target')[1:]) for r in etree.fromstring(z.read(n))}


OFF = {('smooth', '0'), ('roundedCorners', '0'), ('autoTitleDeleted', '0'), ('overlay', '0'), ('delete', '0'), ('majorTickMark', 'out'), ('minorTickMark', 'none'), ('varyColors', '0'), ('invertIfNegative', '0'), ('dispRSqr', '0'), ('dispEq', '0')} | {('show' + n, '0') for n in ('LegendKey', 'Val', 'CatName', 'SerName', 'Percent', 'BubbleSize')}


def plain(e):
    """without the settings that are off: Excel 2007 (XlsxWriter too) leaves them out, SpreadsheetPro writes them out"""
    for d in list(e.iter('{%s}*' % C)):
        if (etree.QName(d).localname, d.get('val')) in OFF: d.getparent().remove(d)


def see(path):
    z = zipfile.ZipFile(path); wb = etree.fromstring(z.read('xl/workbook.xml')); wr = rels(z, 'xl/workbook.xml'); out = {}; q = lambda e, x: e.xpath(x.replace('/', '/*').replace('~', 'local-name()='))
    for sh in wb.iter('{*}sheet'):
        p = wr[sh.get('{%s}id' % R)][1]; l = out[sh.get('name')] = []
        for t, dp in rels(z, p).values():
            if t != 'drawing': continue
            dr = rels(z, dp)
            for a in etree.fromstring(z.read(dp)):
                c = next(a.iter('{%s}chart' % C), None)
                if c is None: continue
                cp = dr[c.get('{%s}id' % R)][1]; x = etree.fromstring(z.read(cp)); at = [[int(e.text) for e in k] for k in a if etree.QName(k).localname in ('from', 'to')] + [[int(k.get('cx')), int(k.get('cy'))] for k in a if etree.QName(k).localname == 'ext']
                kinds = [etree.QName(e).localname for e in x.iter('{*}plotArea') for e in e if etree.QName(e).localname.endswith('Chart')]
                refs = [f.text for f in x.iter('{%s}f' % C)]; vals = [[v.text for v in k.iter('{%s}v' % C)] for k in x.iter('{%s}numCache' % C, '{%s}strCache' % C)]
                ti = x.find('{%s}chart/{%s}title' % (C, C)); drop = lambda e: [d.getparent().remove(d) for d in list(e.iter('{%s}numCache' % C, '{%s}strCache' % C))]
                sans = etree.fromstring(z.read(cp)); drop(sans); plain(sans); l.append({'at': at, 'kinds': kinds, 'refs': refs, 'vals': vals, 'title': ''.join(t.text or '' for t in ti.iter('{*}t')) if ti is not None else None, 'parts': sorted(t for t, _ in rels(z, cp).values()), 'xml': re.sub(r'\s+', ' ', etree.tostring(sans, method='c14n').decode())})
    ct = z.read('[Content_Types].xml').decode(); missing = [n for n in z.namelist() if re.search(r'(charts|drawings|theme)/[^/]+\.xml$', n) and '/' + n not in ct]
    th = z.read('xl/theme/theme1.xml') if 'xl/theme/theme1.xml' in z.namelist() else None
    return {'sheets': out, 'untyped': missing, 'theme': th and re.sub(r'\s+', ' ', etree.tostring(etree.fromstring(th), method='c14n').decode()), 'themed': 'theme' in [t for t, _ in wr.values()]}


def lo(path):
    with tempfile.TemporaryDirectory() as t:
        subprocess.run(['soffice', '-env:UserInstallation=file://' + t + '/lo', '--headless', '--convert-to', 'ods', '--outdir', t, path], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
        z = zipfile.ZipFile(os.path.join(t, os.path.basename(path).rsplit('.', 1)[0] + '.ods')); out = []; top = etree.fromstring(z.read('content.xml'))
        for tab in top.iter('{*}table'):
            for o in tab.iter('{*}object'):
                n = next((v for k, v in o.attrib.items() if k.endswith('}href')), '').replace('./', '')
                if n + '/content.xml' not in z.namelist(): continue
                x = etree.fromstring(z.read(n + '/content.xml')); at = lambda e, k: next((v for a, v in e.attrib.items() if a.endswith('}' + k)), None); nam = next((v for k, v in tab.attrib.items() if k.endswith('}name')), '')
                out.append([nam, at(next(x.iter('{*}chart')), 'class'), [[at(s, 'class'), at(s, 'values-cell-range-address'), at(s, 'label-cell-address')] for s in x.iter('{*}series')],
                            [''.join(c.itertext()).strip() for tb in x.iter('{*}table') for r in tb.iter('{*}table-row') for c in r if etree.QName(c).localname == 'table-cell'],
                            [sorted({v for e in x.iter() for k, v in e.attrib.items() if k.endswith('}interpolation')}), len(list(x.iter('{*}equation')))]])
    return sorted(out, key=json.dumps)


def xsd(path, d):
    z = zipfile.ZipFile(path); bad = []; S = {}
    for n in z.namelist():
        k = 'dml-chart.xsd' if re.match(r'xl/charts/chart\d+\.xml$', n) else 'dml-spreadsheetDrawing.xsd' if re.match(r'xl/drawings/drawing\d+\.xml$', n) else 'sml.xsd' if re.match(r'xl/(workbook|worksheets/sheet\d+)\.xml$', n) else None
        if not k: continue
        if k not in S: S[k] = etree.XMLSchema(etree.parse(os.path.join(d, k)))
        if not S[k].validate(etree.fromstring(z.read(n))): bad += ['%s: %s' % (n, e.message[:300]) for e in S[k].error_log if 'namespace}space' not in e.message][:5]
    return bad


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == 'make': make(a[1])
    else: print(json.dumps({'see': see, 'lo': lo, 'xsd': xsd}[a[0]](*a[1:])))
