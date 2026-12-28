#!/usr/bin/env python3
# 1.6.5 (plan-1.6.5 Part 17, item 3): a made-up workbook with results that fill several cells, as Excel stores them, and
# formulas from before Excel had them. sprofa_t.js uses it. "make FILE"; "dump FILE" the cells of the first sheet, the
# names, the lists of allowed values; "lo FILE" LibreOffice's values after working all out anew (AT: what it can).
import json, os, re, subprocess, sys, tempfile, zipfile
import xml.etree.ElementTree as ET
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import sprof_xlsx
what, path = sys.argv[1:3]
ROWS = [('Pears', 4), ('Apples', 7), ('Pears', 2), ('Plums', 9)]   # A2:B5
# a formula that fills by itself, its range, the values Excel has saved for it
DYN = [('D2:D4', '_xlfn._xlws.SORT(_xlfn.UNIQUE(A2:A5))', ['Apples', 'Pears', 'Plums']), ('E2:E5', 'B2:B5*2', [8, 14, 4, 18]), ('F2:F3', '_xlfn._xlws.FILTER(B2:B5,A2:A5="Pears")', [4, 2]),
       ('H2:K2', 'TRANSPOSE(B2:B5)', [4, 7, 2, 9]), ('H4', 'SUM(IF(A2:A5="Pears",B2:B5))', [6]), ('H5:H6', '_xlfn.SEQUENCE(2)+_xlfn.SINGLE(B2:B5)', [10, 11])]
# from before, or giving one value: Excel shows @ where such a formula takes one value of a list
OLD = {'M2': ('B2:B5*2', 8), 'M3': ('SUM(B2:B5)', 22), 'M4': ('SUMPRODUCT((A2:A5="Pears")*B2:B5)', 6), 'M5': ('INDEX(B2:B5,2)', 7), 'M6': ('ROWS(_xlfn.ANCHORARRAY(D2))', 3), 'M7': ('VLOOKUP("Plums",A2:B5,2,FALSE)', 9), 'M8': ('SUM(_xlfn.ANCHORARRAY(F2))', 6)}
AT = ['E2', 'E3', 'E5', 'H2', 'I2', 'K2', 'H4', 'M2', 'M3', 'M4', 'M5', 'M7', 'O2', 'O3', 'O4', 'P2', 'P4']
if what == 'make':
    import xlsxwriter
    wb = xlsxwriter.Workbook(path); ws = wb.add_worksheet('List'); ws.write_row(0, 0, ['Item', 'Qty'])
    for i, r in enumerate(ROWS): ws.write_row(i + 1, 0, r)
    for at, f, vals in DYN:
        ws.write_dynamic_array_formula(at, '=' + f, None, vals[0]); m = re.match(r'([A-Z])(\d+)', at)
        for i, v in enumerate(vals[1:], 1): ws.write(*((int(m[2]) - 1, ord(m[1]) - 65 + i) if at == 'H2:K2' else (int(m[2]) - 1 + i, ord(m[1]) - 65)), v)
    for a, (f, v) in OLD.items(): ws.write_formula(a, '=' + f, None, v)
    # entered with Ctrl+Shift+Enter over three rows and two columns: repeated across, #N/A below
    ws.write_array_formula('O2:P4', '{=B2:B3+1}', None, 5)
    for a, v in [('P2', 5), ('O3', 8), ('P3', 8)]: ws.write(a, v)
    for a in ('O4', 'P4'): ws.write_formula(a, '=NA()', None, '#N/A')
    ws.data_validation('R2', {'validate': 'list', 'source': '=_xlfn.ANCHORARRAY($D$2)'}); wb.define_name('Kinds', '=_xlfn.ANCHORARRAY(List!$D$2)')
    wb.close()
    # the two cells below, as an array formula leaves them: values, not formulas
    z = zipfile.ZipFile(path); parts = {n: z.read(n) for n in z.namelist()}; z.close(); n = 'xl/worksheets/sheet1.xml'
    parts[n] = re.sub(rb'<c r="(O4|P4)"[^>]*><f>NA\(\)</f><v>#N/A</v></c>', rb'<c r="\1" t="e"><v>#N/A</v></c>', parts[n]); assert parts[n].count(b't="e"') == 2
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
        for k, v in parts.items(): z.writestr(k, v)
elif what == 'dump':
    o = sprof_xlsx.dump(path); o['lists'] = [e.text for e in ET.fromstring(zipfile.ZipFile(path).read('xl/worksheets/sheet1.xml')).iter('{%s}formula1' % sprof_xlsx.NS)]; print(json.dumps(o))
else:
    import openpyxl
    with tempfile.TemporaryDirectory() as d:
        os.makedirs(d + '/lo/user'); open(d + '/lo/user/registrymodifications.xcu', 'w').write('<?xml version="1.0" encoding="UTF-8"?><oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="OOXMLRecalcMode" oor:op="fuse"><value>0</value></prop></item></oor:items>')
        subprocess.run(['soffice', '-env:UserInstallation=file://' + d + '/lo', '--headless', '--convert-to', 'xlsx', '--outdir', d + '/o', path], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
        ws = openpyxl.load_workbook(d + '/o/' + os.path.basename(path), data_only=True).worksheets[0]; print(json.dumps({a: ws[a].value for a in AT}))
