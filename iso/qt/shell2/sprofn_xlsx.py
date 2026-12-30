#!/usr/bin/env python3
# 1.6.5 (plan-1.6.5 Part 17, item 8, its first half): a made-up workbook with maths, matrices, units and number systems, as Excel stores it: _xlfn. before those that came
# after its 2007 format, none before the others; a result of several cells as an array formula. sprofn_t.js uses it. "make FILE"; "dump FILE" its formulas and values
# (openpyxl opens it too); "lo FILE": the cells to which LibreOffice, working it all out anew, gives another value. The values are worked out here.
import json, math, os, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import openpyxl, sprof_xlsx
what, path = sys.argv[1:3]
M = [(2, 1), (1, 3)]   # A2:B3; its determinant is 5
ONE = {'D2': ('_xlfn.BASE(255,16)', 'FF'), 'D3': ('_xlfn.BITAND(13,25)', 9), 'D4': ('_xlfn.DECIMAL("zap",36)', 45745), 'D5': ('_xlfn.ARABIC("MCMXII")', 1912), 'D6': ('_xlfn.SEC(1)', 1 / math.cos(1)), 'D7': ('_xlfn.COTH(2)', 1 / math.tanh(2)), 'D8': ('_xlfn.ACOT(2)', math.atan(.5)), 'D9': ('_xlfn.CEILING.MATH(-5.5,2,-1)', -6), 'D10': ('_xlfn.FLOOR.PRECISE(-3.2,1)', -4), 'D11': ('_xlfn.COMBINA(4,3)', 20), 'D12': ('_xlfn.PERMUTATIONA(3,2)', 9), 'D13': ('_xlfn.ERFC.PRECISE(1)', math.erfc(1)), 'D14': ('_xlfn.ENCODEURL("a b")', 'a%20b'), 'D15': ('_xlfn.BITLSHIFT(4,2)', 16),
       'E2': ('COMBIN(49,6)', math.comb(49, 6)), 'E3': ('CONVERT(5,"mi","km")', 8.04672), 'E4': ('CONVERT(68,"F","C")', 20), 'E5': ('BIN2DEC(1111111111)', -1), 'E6': ('DEC2HEX(-1)', 'FFFFFFFFFF'), 'E7': ('ROMAN(499,1)', 'LDVLIV'), 'E8': ('SINH(1)', math.sinh(1)), 'E9': ('MULTINOMIAL(2,3,4)', 1260), 'E10': ('SERIESSUM(2,1,2,A2:B3)', 2 * 2 + 1 * 8 + 1 * 32 + 3 * 128), 'E11': ('SUMXMY2(A2:A3,B2:B3)', 5), 'E12': ('ERF(1)', math.erf(1)), 'E13': ('MDETERM(A2:B3)', 5), 'E14': ('FACTDOUBLE(7)', 105), 'E15': ('ISO.CEILING(4.3,2)', 6)}
MANY = {'G2:H3': ('MINVERSE(A2:B3)', [(.6, -.2), (-.2, .4)]), 'G5:H6': ('MMULT(A2:B3,A2:B3)', [(5, 5), (5, 10)]), 'G8:H9': ('_xlfn.MUNIT(2)', [(1, 0), (0, 1)])}
if what == 'make':
    import xlsxwriter
    wb = xlsxwriter.Workbook(path); ws = wb.add_worksheet('Maths'); ws.write_row(0, 0, ['A', 'B'])
    for i, r in enumerate(M): ws.write_row(i + 1, 0, r)
    for c, (f, v) in ONE.items(): ws.write_formula(c, '=' + f, None, v)
    for g, (f, v) in MANY.items():
        ws.write_dynamic_array_formula(g, '=' + f, None, v[0][0]); r0 = int(g[1])
        for i, r in enumerate(v):
            for j, x in enumerate(r):
                if i or j: ws.write_number(r0 - 1 + i, 6 + j, x)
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
