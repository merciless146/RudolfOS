#!/usr/bin/env python3
"""1.6.5 (docs/plan-1.6.5.md Part 17, item 2b): made-up .xlsx files with links for sprofh_t.js, and what other readers see.
   sprofh_xlsx.py make DIR   links.xlsx, as Excel writes it (XlsxWriter; a link over several cells is added by hand)
   sprofh_xlsx.py see FILE   the sheets' links, from the XML and its relationships, and what openpyxl reads, as JSON
   sprofh_xlsx.py lo FILE    the links LibreOffice reads (through .fods), as JSON"""
import json, os, re, subprocess, sys, tempfile, zipfile
from lxml import etree
from sprofk_xlsx import edit, xsd
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'


def make(d):
    import xlsxwriter as xw
    out = os.path.join(d, 'links.xlsx'); wb = xw.Workbook(out); s = wb.add_worksheet('List'); plain = wb.add_format({'bold': 1}); o = wb.add_worksheet('My notes')
    s.set_column(0, 0, 40)
    s.write_url('A1', 'https://example.org/', None, 'Site'); s.write_url('A2', 'https://example.org/a?x=1&y="two"#part-3', plain, 'Query', 'Tip with "quotes" & <signs>')
    s.write_url('A3', 'mailto:ann@example.org?subject=Pears%20%26%20plums', None, 'Ann'); s.write_url('A4', "internal:'My notes'!B2", None, 'Notes'); s.write_url('A5', 'internal:A9', None, 'Below')
    s.write_url('A6', 'external:Other book.xlsx', None, 'Beside'); s.write_url('A7', 'external:Other book.xlsx#Sheet1!B2', None, 'Beside, a place'); s.write_url('A8', 'https://example.org/', None, 'Site again')
    s.write('A9', 'here'); s.merge_range('A10:C11', '', plain); s.write_url('A10', 'https://example.org/merged', plain, 'Merged')
    s.write_number('A12', 1234.5); s.write_url('B13', 'https://example.org/r', None, 'r')                     # a link over A13:C14 (below)
    s.write_url('A15', 'ftp://example.org/x', None, 'Old'); s.write_comment('A1', 'a note'); s.write_formula('A16', '=HYPERLINK("https://example.org/f?n="&A12,"Made")', None, 'Made'); s.write_formula('A17', '=1+1', None, 2)
    s.data_validation('E1', {'validate': 'list', 'source': ['a', 'b']}); c = wb.add_chart({'type': 'column'}); c.add_series({'values': '=List!$A$12:$A$12'}); s.insert_chart('F2', c)
    o.write_url('B2', 'internal:List!A1', None, 'Back'); wb.close()
    p = 'xl/worksheets/sheet1.xml'
    edit(out, [(p, '<hyperlink ref="B13"', '<hyperlink ref="A13:C14"'), (p, '</hyperlinks>', '<hyperlink ref="A17" location="List!A12" display="2"/></hyperlinks>')])


def see(path):
    import openpyxl
    z = zipfile.ZipFile(path); wbx = etree.fromstring(z.read('xl/workbook.xml')); rel = lambda p: {r.get('Id'): r for r in etree.fromstring(z.read(p))} if p in z.namelist() else {}
    br, out = rel('xl/_rels/workbook.xml.rels'), {}
    for s in wbx.iter('{%s}sheet' % NS):
        p = 'xl/' + br[s.get('{%s}id' % R)].get('Target').replace('/xl/', ''); rs = rel(p.replace('worksheets/', 'worksheets/_rels/') + '.rels'); l = []
        for h in etree.fromstring(z.read(p)).iter('{%s}hyperlink' % NS):
            r = rs.get(h.get('{%s}id' % R)); assert r is None or (r.get('Type') == R + '/hyperlink' and r.get('TargetMode') == 'External'), etree.tostring(h)
            l.append([h.get('ref'), r.get('Target') if r is not None else None, h.get('location'), h.get('tooltip')])
        out[s.get('name')] = sorted(l)
    wb = openpyxl.load_workbook(path)
    return {'xml': out, 'openpyxl': {s.title: sorted([c.coordinate, c.hyperlink.target, c.hyperlink.location, c.hyperlink.tooltip] for row in s.iter_rows() for c in row if getattr(c, 'hyperlink', None)) for s in wb}}


def lo(path):
    with tempfile.TemporaryDirectory() as t:
        subprocess.run(['soffice', '-env:UserInstallation=file://' + t + '/lo', '--headless', '--convert-to', 'fods', '--outdir', t, path], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
        x = open(os.path.join(t, os.path.basename(path).rsplit('.', 1)[0] + '.fods'), encoding='utf8').read()
    x = x[x.index('<office:body>'):]
    return {'links': [[re.sub(r'.*/(?=[^/]*book)', '', a), re.sub('<[^>]+>', '', b)] for a, b in re.findall(r'<text:a xlink:href="([^"]*)"[^>]*>(.*?)</text:a>', x, re.S)], 'made': re.findall(r'table:formula="(of:=HYPERLINK[^"]*)"[^>]*office:string-value="([^"]*)"', x)}


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == 'make': make(a[1])
    else: print(json.dumps({'see': see, 'lo': lo, 'xsd': xsd}[a[0]](*a[1:])))
