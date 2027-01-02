#!/usr/bin/env python3
"""1.6.5 (docs/plan-1.6.5.md Part 25, item 9): tables in .xlsx files for sptable165_t.js, and what a second and a third reader see.
   sptable_xlsx.py make FILE       a made-up workbook with two tables (XlsxWriter writes them as Excel does): one filtered, with totals, a column
                                   worked out by the columns' names and headings with signs in them; one without buttons. Formulas outside name them
   sptable_xlsx.py see FILE        its tables as their parts say, and every formula, as JSON (openpyxl)
   sptable_xlsx.py lo FILE         what LibreOffice works out for every cell, its own saved values thrown away, as JSON
   sptable_xlsx.py xsd FILE XSD    each sheet and table checked against ECMA-376's schema (not in the workflow: the schema is not ours to ship)"""
import json, os, re, subprocess, sys, tempfile, zipfile
import openpyxl
ROWS = [('Lamp', 12.5, 4), ('Chair', 80, 2), ('Desk', 140, 1), ('Rug', 35, 3)]


def make(out):
    import xlsxwriter
    w = xlsxwriter.Workbook(out); s = w.add_worksheet('Stock'); n = w.add_worksheet('Sums')
    s.add_table('B2:E7', {'name': 'Goods', 'data': ROWS, 'total_row': True, 'style': 'Table Style Medium 9', 'first_column': True, 'columns': [
        {'header': 'Item', 'total_string': 'All'}, {'header': "Price [each] 'net'", 'total_function': 'average'}, {'header': 'Sold\nso far', 'total_function': 'sum'},
        {'header': 'Worth', 'formula': '=Goods[[#This Row],[Sold\nso far]]*10', 'total_function': 'max'}]})
    s.add_table('H2:I4', {'name': 'Small', 'data': [('x', 1), ('y', 2)], 'autofilter': False, 'banded_rows': False, 'style': None, 'columns': [{'header': 'Key'}, {'header': 'Val'}]})
    for i, r in enumerate(ROWS):
        s.write_formula(2 + i, 4, '=Goods[[#This Row],[Sold\nso far]]*10', None, r[2] * 10)
    n.write_formula('A1', '=SUM(Goods[Sold\nso far])', None, 10); n.write_formula('A2', "=MAX(Goods[Price '[each'] ''net''])", None, 140); n.write_formula('A3', '=SUM(Small[Val])*2', None, 6)
    n.write_formula('A4', '=Goods[[#Totals],[Worth]]', None, 40); w.define_name('Pieces', '=Goods[Sold\nso far]'); n.write_formula('A5', '=SUM(Pieces)', None, 10)
    w.close()


def see(f):
    b = openpyxl.load_workbook(f); z = zipfile.ZipFile(f); out = {'tables': {}, 'f': {}, 'names': {k: v.attr_text for k, v in b.defined_names.items()}, 'parts': sorted(p for p in z.namelist() if '/tables/' in p), 'hidden': {}}
    for s in b:
        out['hidden'][s.title] = [r for r, d in s.row_dimensions.items() if d.hidden]
        for t in s.tables.values():
            i = t.tableStyleInfo
            out['tables'][t.name] = {'at': s.title + '!' + t.ref, 'id': t.id, 'tot': t.totalsRowCount or 0, 'filter': t.autoFilter and t.autoFilter.ref, 'only': {c.colId: list(c.filters.filter) for c in (t.autoFilter.filterColumn if t.autoFilter else [])},
                                     'cols': [[c.name, c.totalsRowFunction or c.totalsRowLabel, c.calculatedColumnFormula and c.calculatedColumnFormula.attr_text] for c in t.tableColumns], 'style': i and [i.name, int(bool(i.showRowStripes)), int(bool(i.showColumnStripes)), int(bool(i.showFirstColumn)), int(bool(i.showLastColumn))]}
            # Excel asks to repair a file whose headings are not the cells' own texts
            heads = [c.value for c in s[t.ref.split(':')[0]:re.sub(r'\d+$', '', t.ref.split(':')[1]) + re.search(r'\d+$', t.ref.split(':')[0])[0]][0]]
            out['tables'][t.name]['same'] = [x.replace('_x000a_', '\n').replace('_x005F_', '_') for x in t.column_names] == heads
        for r in s.iter_rows():
            for c in r:
                if c.data_type == 'f': out['f'][s.title + '!' + c.coordinate] = c.value if isinstance(c.value, str) else c.value.text
    return out


def lo(f):
    with tempfile.TemporaryDirectory() as d:
        # (the saved values are taken out, so that what comes back was worked out there)
        g = os.path.join(d, 'in.xlsx'); a = zipfile.ZipFile(f)
        with zipfile.ZipFile(g, 'w') as o:
            for p in a.namelist():
                x = a.read(p)
                o.writestr(p, re.sub(rb'(</f>)<v>[^<]*</v>', rb'\1', x) if p.startswith('xl/worksheets/sheet') else x)
        subprocess.run(['soffice', '-env:UserInstallation=file://' + d + '/p', '--headless', '--convert-to', 'xlsx:Calc MS Excel 2007 XML', '--outdir', d + '/o', g], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
        b = openpyxl.load_workbook(d + '/o/in.xlsx', data_only=True); return {s.title: {c.coordinate: c.value for r in s.iter_rows() for c in r if c.value is not None} for s in b}


def xsd(f, schema):
    from lxml import etree
    x = etree.XMLSchema(etree.parse(schema)); z = zipfile.ZipFile(f); out = []
    for p in z.namelist():
        if re.match(r'xl/(worksheets/sheet|tables/)[^/]*\.xml$', p):
            d = etree.fromstring(z.read(p))
            if not x.validate(d): out += [p + ': ' + str(e.message)[:200] for e in x.error_log if 'namespace}space' not in e.message]     # (xml:space, which Excel writes too)
    return out


if __name__ == '__main__':
    a = sys.argv
    if a[1] == 'make': make(a[2])
    else: print(json.dumps({'see': see, 'lo': lo, 'xsd': xsd}[a[1]](*a[2:])))
