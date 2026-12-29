#!/usr/bin/env python3
# 1.6.5 (plan-1.6.5 Part 17, item 6): a made-up workbook with trends, statistics, distributions and tests, as Excel stores it: _xlfn. before those
# newer than its 2007 file format, none before the older; one array formula as Excel fills it by itself, one entered with Ctrl+Shift+Enter.
# sprofr_t.js uses it. "make FILE"; "dump FILE" its formulas and values (openpyxl opens it too); "lo FILE": the cells to which LibreOffice, working it
# all out anew, gives another value. The values are scipy's.
import json, os, re, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import openpyxl, sprof_xlsx
what, path = sys.argv[1:3]
ROWS = [(1, 10), (2, 14), (3, 15), (4, 21)]   # A2:B5
ONE = {'J2': ('_xlfn.FORECAST.LINEAR(5,B2:B5,A2:A5)', 23.5), 'J3': ('_xlfn.NORM.S.DIST(1,TRUE)', .8413447460685429), 'J4': ('NORMSDIST(1)', .8413447460685429), 'J5': ('_xlfn.T.INV.2T(0.05,4)', 2.7764451051977987),
       'J6': ('_xlfn.T.TEST(A2:A5,B2:B5,2,3)', 0.0089570), 'J7': ('PERCENTRANK(B2:B5,15)', .666), 'J8': ('LINEST(B2:B5,A2:A5)', 3.4), 'J9': ('_xlfn.BINOM.DIST(2,4,0.5,FALSE)', .375), 'J10': ('_xlfn.CHISQ.TEST(A2:A5,{2;2;2;4})', .8012519569), 'J11': ('SUM(TREND(B2:B5,A2:A5,5))', 23.5), 'J12': ('GEOMEAN(B2:B5)', 14.491376)}
if what == 'make':
    import xlsxwriter
    from math import prod, sqrt
    ONE['J12'] = (ONE['J12'][0], prod(r[1] for r in ROWS) ** .25)
    from scipy import stats
    a, b = zip(*ROWS); ONE['J10'] = (ONE['J10'][0], float(stats.chi2.sf(1.0, 3))); ONE['J6'] = (ONE['J6'][0], float(stats.ttest_ind(a, b, equal_var=False).pvalue)); ONE['J5'] = (ONE['J5'][0], float(stats.t.isf(.025, 4)))  # to all their digits
    wb = xlsxwriter.Workbook(path); ws = wb.add_worksheet('List'); ws.write_row(0, 0, ['Month', 'Sales'])
    for i, r in enumerate(ROWS): ws.write_row(i + 1, 0, r)
    for c, (f, v) in ONE.items(): ws.write_formula(c, '=' + f, None, v)
    for dyn, at, f, vals in [(1, 'D2:D3', 'TREND(B2:B5,A2:A5,{5;6})', [[23.5], [26.9]]), (1, 'H2:H4', 'FREQUENCY(B2:B5,{12;15})', [[1], [2], [1]]), (0, 'E2:F6', 'LINEST(B2:B5,A2:A5,TRUE,TRUE)', [[3.4, 6.5], [sqrt(2.1 / 5), sqrt(2.1 * (1 / 4 + 2.5 ** 2 / 5))], [57.8 / 62, sqrt(2.1)], [57.8 / 2.1, 2], [57.8, 4.2]]  # by hand: what is left is 0.1, 0.7, -1.7, 0.9
                                 )]:
        (ws.write_dynamic_array_formula if dyn else ws.write_array_formula)(at, '=' + f, None, vals[0][0]); m = re.match(r'([A-Z])(\d+)', at)
        for i, r in enumerate(vals):
            for j, v in enumerate(r):
                if i or j: ws.write(int(m[2]) - 1 + i, ord(m[1]) - 65 + j, v)
    wb.close()
elif what == 'dump': openpyxl.load_workbook(path); print(json.dumps(sprof_xlsx.dump(path)))
else:
    with tempfile.TemporaryDirectory() as d:
        os.makedirs(d + '/prof/user'); open(d + '/prof/user/registrymodifications.xcu', 'w').write('<?xml version="1.0" encoding="UTF-8"?><oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="OOXMLRecalcMode" oor:op="fuse"><value>0</value></prop></item></oor:items>')
        subprocess.run(['soffice', f'-env:UserInstallation=file://{d}/prof', '--headless', '--convert-to', 'xlsx', '--outdir', d + '/out', path], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=300)
        a, b = (openpyxl.load_workbook(p, data_only=True).worksheets[0] for p in (path, os.path.join(d, 'out', os.path.basename(path)))); o = []
        for row in a.iter_rows():
            for c in row:
                # LibreOffice rounds what PERCENTRANK cuts (0.666 on Microsoft's page)
                x, y = c.value, b[c.coordinate].value
                if c.coordinate != 'J7' and not (abs(x - y) <= 1e-9 * max(1, abs(x)) if isinstance(x, (int, float)) and isinstance(y, (int, float)) else x == y): o.append([c.coordinate, x, y])
        print(json.dumps(o))
