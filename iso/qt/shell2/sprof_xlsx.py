#!/usr/bin/env python3
"""1.6.5 (docs/plan-1.6.5.md Part 17, item 1): .xlsx files as Excel writes them, for sprof_t.js, and what a saved one holds.
   sprof_xlsx.py make OUT.xlsx     a made-up workbook: functions SpreadsheetPro lacks with their saved values, _xlfn. and
                                   _xlws. marks, array formulas of both kinds, names that are not ranges, errors as values
   sprof_xlsx.py dump FILE.xlsx    its formulas, values and names as JSON
   Written by hand, part by part, from ECMA-376 and the marks Excel uses; checked by opening it in LibreOffice."""
import json, re, sys, zipfile
import xml.etree.ElementTree as ET
NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
esc = lambda s: str(s).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
LIST = [('Pears', 4, 'east'), ('Apples', 7, 'west'), ('Pears', 2, 'east'), ('Plums', 9, 'east')]
# cell: (formula as Excel stores it, saved value, attributes of <f>, attributes of <c>)
# (BAHTTEXT stands for "a function SpreadsheetPro lacks": the plan leaves it out for good; its value here is made up)
F = {
    'E2': ('BAHTTEXT(B2:B5)', 22), 'E3': ('IFERROR(FVSCHEDULE(2.5,B2:B5),"")', 2.5), 'E4': ('E2*2', 44),
    'E5': ('_xlfn.XLOOKUP("Plums",A2:A5,B2:B5)', 9), 'E6': ('_xlfn.IFS(B2>5,"many",TRUE,"few")', 'few'),
    'E7': ('_xlfn.TEXTJOIN("; ",TRUE,A2:A3)&" _xlfn.IFS("', 'Pears; Apples _xlfn.IFS('), 'E8': ('_xlfn.CONCAT(A2,A3)', 'PearsApples'),
    'E9': ('_xlfn.MAXIFS(B2:B5,C2:C5,"east")-_xlfn.MINIFS(B2:B5,C2:C5,"east")', 7), 'E10': ('_xlfn.SWITCH(B2,4,"four","other")', 'four'),
    'E11': ('_xlfn.STDEV.S(B2:B5)', 3.1091263510296048), 'E12': ('_xlfn.LET(_xlpm.x,B2,_xlpm.y,B3,_xlpm.x*_xlpm.y+LEN("x"))', 29),
    'E13': ('_xlfn.BRANDNEW(B2)', 'new'), 'E14': ('B2*Rate', 0.32), 'E15': ('SUM(Total)', 22),
    'E16': ('_xlfn.XLOOKUP("none",A2:A5,B2:B5)', {'e': '#N/A'}), 'E17': ('Tbl[[#Totals],[Qty]]', 22), 'E18': ('LOOKUP(3,{1,2,3},{TRUE,FALSE,TRUE})', True),
    'E19': ('SUMPRODUCT((C2:C5="east")*B2:B5)', 15), 'E20': ('_xlfn.LAMBDA(_xlpm.a,_xlpm.a+1)(B2)', 5, 't="array" ref="E20"', 'cm="1"'),
    'G2': ('_xlfn._xlws.SORT(_xlfn.UNIQUE(A2:A5))', 'Apples', 't="array" ref="G2:G4"', 'cm="1"'),
    'H2': ('SUM(B2:B5*(C2:C5="east"))', 15, 't="array" ref="H2"', ''),
    'I2': ('B2:B4*2', 8, 't="array" ref="I2:I4"', ''),
    'J2': ('_xlfn._xlws.FILTER(B2:B5,C2:C5="north")', {'e': '#CALC!'}, 't="array" ref="J2"', 'cm="1"'),
    'K2': ('SUM(G2:G4,I2:I4)', 26), 'K3': ('G4&"!"', 'Plums!'), 'K4': ('SUM(_xlfn.ANCHORARRAY(G2))+COUNTA(G2:G4)', 3),
    'H4': ('SUM(B2:B5)', 22, 't="array" ref="H4"', 'cm="1"'),
    # results of several cells with a function SpreadsheetPro lacks: Excel's two kinds
    'N2': ('_xlfn.TRIMRANGE(A2:A3)', 'Pears', 't="array" ref="N2:N3"', 'cm="1"'), 'O2': ('B2:B4+0*FVSCHEDULE(1,B2:B5)', 4, 't="array" ref="O2:O4"', ''),
}
V = {'N3': 'Apples', 'O3': 7, 'O4': 2, 'G3': 'Pears', 'G4': 'Plums', 'I3': 14, 'I4': 4, 'M2': {'e': '#N/A'}, 'M3': {'e': '#DIV/0!'}}
META = ('<metadata xmlns="%s" xmlns:xda="http://schemas.microsoft.com/office/spreadsheetml/2017/dynamicarray"><metadataTypes count="1"><metadataType name="XLDAPR" minSupportedVersion="120000" copy="1" pasteAll="1" pasteValues="1" merge="1" splitFirst="1" rowColShift="1" clearFormats="1" clearComments="1" assign="1" coerce="1" cellMeta="1"/></metadataTypes>'
        '<futureMetadata name="XLDAPR" count="1"><bk><extLst><ext uri="{bdbb8cdc-fa1e-496e-a857-3c3f30c029c3}"><xda:dynamicArrayProperties fDynamic="1" fCollapsed="0"/></ext></extLst></bk></futureMetadata><cellMetadata count="1"><bk><rc t="1" v="0"/></bk></cellMetadata></metadata>' % NS)


def cell(ref, f=None, v=None, fa='', ca=''):
    t = ' t="e"' if isinstance(v, dict) else ' t="b"' if isinstance(v, bool) else ' t="str"' if isinstance(v, str) else ''
    tx = '' if v is None else '<v>%s</v>' % esc(v['e'] if isinstance(v, dict) else int(v) if isinstance(v, bool) else v)
    return '<c r="%s"%s%s>%s%s</c>' % (ref, t, ' ' + ca if ca else '', '<f%s>%s</f>' % (' ' + fa if fa else '', esc(f)) if f else '', tx)


def make(out):
    cells = {'A1': (None, 'Item'), 'B1': (None, 'Qty'), 'C1': (None, 'Side')}
    for i, row in enumerate(LIST):
        for c, v in zip('ABC', row): cells[c + str(i + 2)] = (None, v)
    cells['B6'] = ('SUBTOTAL(109,Tbl[Qty])', 22)
    cells.update(F); cells.update({k: (None, v) for k, v in V.items()})
    key = lambda a: (int(re.sub(r'\D', '', a)), len(re.sub(r'\d', '', a)), a)
    rows = {}
    for a in sorted(cells, key=key): rows.setdefault(key(a)[0], []).append(cell(a, *cells[a]))
    sheet = '<worksheet xmlns="%s" xmlns:r="%s"><sheetData>%s</sheetData><tableParts count="1"><tablePart r:id="rId1"/></tableParts></worksheet>' % (NS, R, ''.join('<row r="%d">%s</row>' % (r, ''.join(c)) for r, c in rows.items()))
    rel = lambda i, t, to: '<Relationship Id="rId%d" Type="%s/%s" Target="%s"/>' % (i, R, t, to)
    rels = lambda *r: HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">%s</Relationships>' % ''.join(r)
    ct = 'application/vnd.openxmlformats-officedocument.spreadsheetml.'
    parts = {
        '[Content_Types].xml': HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
        + ''.join('<Override PartName="/xl/%s" ContentType="%s%s+xml"/>' % (p, ct, t) for p, t in (('workbook.xml', 'sheet.main'), ('worksheets/sheet1.xml', 'worksheet'), ('metadata.xml', 'sheetMetadata'), ('tables/table1.xml', 'table'))) + '</Types>',
        '_rels/.rels': rels(rel(1, 'officeDocument', 'xl/workbook.xml')),
        'xl/_rels/workbook.xml.rels': rels(rel(1, 'worksheet', 'worksheets/sheet1.xml'), rel(2, 'sheetMetadata', 'metadata.xml')),
        'xl/workbook.xml': HEAD + '<workbook xmlns="%s" xmlns:r="%s"><sheets><sheet name="List" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="Rate">0.08</definedName><definedName name="Total">List!$B$2:$B$5</definedName><definedName name="Twice">SUM(List!$B$2:$B$5)*2</definedName></definedNames></workbook>' % (NS, R),
        'xl/worksheets/sheet1.xml': HEAD + sheet, 'xl/worksheets/_rels/sheet1.xml.rels': rels(rel(1, 'table', '../tables/table1.xml')), 'xl/metadata.xml': HEAD + META,
        'xl/tables/table1.xml': HEAD + '<table xmlns="%s" id="1" name="Tbl" displayName="Tbl" ref="A1:C6" totalsRowCount="1"><autoFilter ref="A1:C5"/><tableColumns count="3"><tableColumn id="1" name="Item"/><tableColumn id="2" name="Qty" totalsRowFunction="sum"/><tableColumn id="3" name="Side"/></tableColumns></table>' % NS,
    }
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for n, t in parts.items(): z.writestr(n, t)


def dump(path):
    z = zipfile.ZipFile(path); q = lambda n: '{%s}%s' % (NS, n); names = z.namelist(); out = {'cells': {}, 'names': {}, 'parts': names}
    for n in names:
        if n.endswith(('.xml', '.rels')): ET.fromstring(z.read(n))      # every part is well-formed
    ss = [''.join(t.text or '' for t in si.iter(q('t'))) for si in ET.fromstring(z.read('xl/sharedStrings.xml'))] if 'xl/sharedStrings.xml' in names else []
    for c in ET.fromstring(z.read('xl/worksheets/sheet1.xml')).iter(q('c')):
        f, v, t = c.find(q('f')), c.find(q('v')), c.get('t'); d = {}
        if f is not None: d['f'] = f.text; d.update({k: f.get(k) for k in ('t', 'ref') if f.get(k)})
        if c.get('cm'): d['cm'] = c.get('cm')
        tx = v.text if v is not None else None
        if t == 'inlineStr': tx = ''.join(x.text or '' for x in c.iter(q('t')))
        if tx is not None or t in ('str', 'inlineStr'): d['v'] = ss[int(tx)] if t == 's' else {'e': tx} if t == 'e' else tx == '1' if t == 'b' else (tx or '') if t in ('str', 'inlineStr') else float(tx)
        out['cells'][c.get('r')] = d
    for d in ET.fromstring(z.read('xl/workbook.xml')).iter(q('definedName')): out['names'][d.get('name')] = d.text
    return out


if __name__ == '__main__':
    if sys.argv[1] == 'make': make(sys.argv[2])
    else: print(json.dumps(dump(sys.argv[2])))
