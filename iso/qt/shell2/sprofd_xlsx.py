#!/usr/bin/env python3
# 1.6.5 (plan-1.6.5 Part 17, item 8, its second half): a made-up workbook with a list that is asked like a database, and functions about cells and sheets, as Excel stores them: _xlfn. before SHEET and
# SHEETS alone. sprofd_t.js uses it. "make FILE"; "dump FILE" its formulas and values (openpyxl opens it too); "lo FILE": the cells to which LibreOffice, working it all out anew,
# gives another value. The values are worked out here.
import json, math, os, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import openpyxl, sprof_xlsx
what, path = sys.argv[1:3]
L = [('Tree', 'Height', 'Age', 'Yield', 'Profit'), ('Apple', 18, 20, 14, 105), ('Pear', 12, 12, 10, 96), ('Cherry', 13, 14, 9, 105), ('Apple', 14, 15, 10, 75), ('Pear', 9, 8, 8, 77), ('Apple', 8, 9, 6, 45)]
Q = {'A1': 'Tree', 'B1': 'Height', 'C1': 'Height', 'B2': '>10', 'C2': '<16'}
ONE = {'G2': ('DSUM(A5:E11,"Profit",A1:C3)', 75 + 96 + 77), 'G3': ('DAVERAGE(A5:E11,"Yield",A1:B2)', 12), 'G4': ('DCOUNT(A5:E11,"Age",A1:C2)', 1), 'G5': ('DCOUNTA(A5:E11,"Profit",A1:A3)', 5), 'G6': ('DGET(A5:E11,"Yield",A1:C2)', 10), 'G7': ('DMAX(A5:E11,5,A1:A3)', 105), 'G8': ('DMIN(A5:E11,5,A1:B2)', 75), 'G9': ('DPRODUCT(A5:E11,"Yield",A1:B2)', 140),
       'G10': ('DSTDEV(A5:E11,"Yield",A1:A3)', 8.8 ** .5), 'G11': ('DSTDEVP(A5:E11,"Yield",A1:A3)', 7.04 ** .5), 'G12': ('DVAR(A5:E11,"Yield",A1:A3)', 8.8), 'G13': ('DVARP(A5:E11,"Yield",A1:A3)', 7.04),
       'H2': ('_xlfn.SHEET()', 1), 'H3': ('_xlfn.SHEET("Other data")', 2), 'H4': ("_xlfn.SHEET('Other data'!B2)", 2), 'H5': ('_xlfn.SHEETS()', 2), 'H6': ('AREAS((A1:B2,D4,E5:E9))', 3), 'H7': ('ISREF(A1)', True), 'H8': ('SUM((B6:B7,D6),1)', 45), 'H9': ('CELL("address",B3)', '$B$3'), 'H10': ('CELL("row",B6:C9)', 6), 'H11': ('CELL("contents",B6)', 18), 'H12': ('CELL("type",A6)', 'l'), 'H13': ('INFO("numfile")', 2), 'H14': ('COUNTIF(F6:F8,">=1/1/2024")', 2)}
if what == 'make':
    import xlsxwriter
    wb = xlsxwriter.Workbook(path); ws = wb.add_worksheet('Trees'); o = wb.add_worksheet('Other data'); o.write('A1', 7)
    for c, v in Q.items(): ws.write(c, v)
    ws.write_formula('A2', '="=Apple"', None, '=Apple'); ws.write_formula('A3', '="=Pear"', None, '=Pear')
    for i, r in enumerate(L): ws.write_row(4 + i, 0, r)
    for i, d in enumerate((45200, 45292, 45400)): ws.write(5 + i, 5, d, wb.add_format({'num_format': 'm/d/yyyy'}))
    for c, (f, v) in ONE.items(): ws.write_formula(c, '=' + f, None, v)
    wb.close()
elif what == 'dump': openpyxl.load_workbook(path); print(json.dumps(sprof_xlsx.dump(path)))
else:
    with tempfile.TemporaryDirectory() as d:
        os.makedirs(d + '/prof/user'); open(d + '/prof/user/registrymodifications.xcu', 'w').write('<?xml version="1.0" encoding="UTF-8"?><oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="OOXMLRecalcMode" oor:op="fuse"><value>0</value></prop></item></oor:items>')
        subprocess.run(['soffice', f'-env:UserInstallation=file://{d}/prof', '--headless', '--convert-to', 'xlsx', '--outdir', d + '/out', path], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=300)
        a, b = (openpyxl.load_workbook(p, data_only=True).worksheets[0] for p in (path, os.path.join(d, 'out', os.path.basename(path)))); o = []
        for row in a.iter_rows():
            for c in row:
                x, y = c.value, b[c.coordinate].value
                if not (abs(x - y) <= 1e-9 * max(1, abs(x)) if isinstance(x, (int, float)) and isinstance(y, (int, float)) else x == y): o.append([c.coordinate, x, y])
        print(json.dumps(o))
