#!/usr/bin/env python3
# 1.6.5 (plan-1.6.5 Part 17, item 2): a made-up list with a filter and totals under it, as Excel writes one, and a
# reader. sprofs_t.js uses it. "make FILE"; "lo FILE" LibreOffice's values of D1:D6 and B8:B9 after working all out anew;
# "raw FILE" the formulas as the file has them.
import json, os, re, subprocess, sys, tempfile, zipfile
what, path = sys.argv[1:3]
ROWS = [('Pears', 4), ('Apples', 7), ('Pears', 2), ('Plums', 9), ('Apples', 1)]   # rows 2 to 6; Plums and Apples filtered out
AT = ['B8', 'B9', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6']
if what == 'make':
    import xlsxwriter
    wb = xlsxwriter.Workbook(path, {'use_future_functions': True}); ws = wb.add_worksheet('List'); ws.write_row(0, 0, ['Item', 'Qty'])
    for i, r in enumerate(ROWS): ws.write_row(i + 1, 0, r)
    ws.autofilter('A1:B6'); ws.filter_column('A', 'x == Pears')
    for i, r in enumerate(ROWS):
        if r[0] != 'Pears': ws.set_row(i + 1, None, None, {'hidden': True})
    ws.set_row(19, None, None, {'hidden': True}); ws.write('F20', 100); ws.write('F21', 1)
    for a, f, v in [('B8', '=SUBTOTAL(9,B2:B6)', 6), ('B9', '=SUBTOTAL(9,B2:B8)', 6), ('D1', '=SUBTOTAL(103,A2:A6)', 2), ('D2', '=AGGREGATE(4,5,B2:B6)', 4), ('D3', '=SUM(B2:B6)', 23), ('D4', '=SUBTOTAL(9,F20:F21)', 101), ('D5', '=SUBTOTAL(109,F20:F21)', 1), ('D6', '=NETWORKDAYS.INTL(46000,46010,11)+RANK.AVG(4,B2:B6)', 13)]: ws.write_formula(a, f, None, v)
    wb.close()
elif what == 'raw':
    print(json.dumps(dict(re.findall(r'<c r="([A-Z]+\d+)"[^>]*><f>([^<]*)</f>', zipfile.ZipFile(path).read('xl/worksheets/sheet1.xml').decode()))))
else:
    import openpyxl
    with tempfile.TemporaryDirectory() as d:
        os.makedirs(d + '/lo/user'); open(d + '/lo/user/registrymodifications.xcu', 'w').write('<?xml version="1.0" encoding="UTF-8"?><oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="OOXMLRecalcMode" oor:op="fuse"><value>0</value></prop></item></oor:items>')
        subprocess.run(['soffice', '-env:UserInstallation=file://' + d + '/lo', '--headless', '--convert-to', 'xlsx', '--outdir', d + '/o', path], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
        ws = openpyxl.load_workbook(d + '/o/' + os.path.basename(path), data_only=True).worksheets[0]; print(json.dumps([ws[a].value for a in AT]))
