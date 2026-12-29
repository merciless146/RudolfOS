#!/usr/bin/env python3
# 1.6.5 (plan-1.6.5 Part 17, item 7): a made-up workbook with loans, payments on dates and depreciation, as Excel stores it: _xlfn. before RRI and PDURATION,
# none before the others. sprofm_t.js uses it. "make FILE"; "dump FILE" its formulas and values (openpyxl opens it too); "lo FILE": the cells to which
# LibreOffice, working it all out anew, gives another value. The values are worked out here, step by step.
import json, os, re, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import openpyxl, sprof_xlsx
what, path = sys.argv[1:3]
ROWS = [(-1000, 46000), (400, 46100), (300, 46400), (500, 46800)]   # A2:B5
ONE = {'D2': 'IPMT(0.06/12,1,360,200000)', 'D3': 'PPMT(0.06/12,1,360,200000)', 'D4': 'CUMIPMT(0.06/12,360,200000,1,12,0)', 'D5': 'CUMPRINC(0.06/12,360,200000,1,12,0)', 'D6': 'XNPV(0.09,A2:A5,B2:B5)', 'D7': 'XIRR(A2:A5,B2:B5)', 'D8': 'MIRR(A2:A5,0.1,0.12)', 'D9': 'IRR(A2:A5)',
       'E2': 'EFFECT(0.0525,4)', 'E3': 'NOMINAL(0.053543,4)', 'E4': '_xlfn.RRI(96,10000,11000)', 'E5': '_xlfn.PDURATION(0.025,2000,2200)', 'E6': 'DB(1000000,100000,6,2,7)', 'E7': 'DDB(2400,300,10,2,1.5)', 'E8': 'VDB(2400,300,120,6,18)', 'E9': 'SYD(30000,7500,10,1)', 'E10': 'DOLLARDE(1.02,16)', 'E11': 'DOLLARFR(1.125,16)', 'E12': 'RATE(48,-200,8000)'}
def values():  # month by month and year by year, and rates by halving
    i = .005; q = (1 + i) ** 360; p = -200000 * i * q / (q - 1); b, it = 200000, []
    for _ in range(12): it.append(-b * i); b += p - it[-1]
    def root(f, lo=-.9, hi=9.0):
        s = f(lo) > 0
        for _ in range(200): m = (lo + hi) / 2; lo, hi = (m, hi) if (f(m) > 0) == s else (lo, m)
        return (lo + hi) / 2
    x = lambda r: sum(v * (1 + r) ** (-(d - 46000) / 365) for v, d in ROWS); left, dep = 2400, []
    for k in range(18): d = max(left * 2 / 120, (left - 300) / (120 - k)); dep.append(d); left -= d
    db = round(1 - .1 ** (1 / 6), 3)
    return dict(zip(ONE, [it[0], p - it[0], sum(it), 12 * p - sum(it), x(.09), root(x), ((400 * 1.12 ** 2 + 300 * 1.12 + 500) / 1000) ** (1 / 3) - 1, root(lambda r: sum(v / (1 + r) ** k for k, (v, d) in enumerate(ROWS))),
        (1 + .0525 / 4) ** 4 - 1, 4 * (1.053543 ** .25 - 1), 1.1 ** (1 / 96) - 1, __import__('math').log(1.1) / __import__('math').log(1.025), (1e6 - 1e6 * db * 7 / 12) * db, 306.0, sum(dep[6:]), 22500 * 10 / 55, 1.125, 1.02, root(lambda r: 8000 - 200 * (1 - (1 + r) ** -48) / r, 1e-6, .5)]))
if what == 'make':
    import xlsxwriter
    wb = xlsxwriter.Workbook(path); ws = wb.add_worksheet('Money'); ws.write_row(0, 0, ['Paid', 'On'])
    for i, r in enumerate(ROWS): ws.write_row(i + 1, 0, r)
    for c, v in values().items(): ws.write_formula(c, '=' + ONE[c], None, v)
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
