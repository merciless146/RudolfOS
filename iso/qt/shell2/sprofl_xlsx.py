#!/usr/bin/env python3
# 1.6.5 (plan-1.6.5 Part 17, item 4): a made-up workbook with LET, LAMBDA and those with them, with the marks Excel stores
# (_xlfn. before the function, _xlpm. before a name, _xlop. where a name may be left out, _xleta. before a function given
# without brackets). sprofl_t.js uses it. "make FILE"; "dump FILE" its formulas, values and names (openpyxl opens it too).
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import openpyxl, sprof_xlsx
what, path = sys.argv[1:3]
ROWS = [('Pears', 4, 1), ('Apples', 7, 2), ('Pears', 2, 3), ('Plums', 9, 4)]   # A2:C5
P = '_xlfn.LAMBDA(_xlpm.%s,%s)'
ONE = {'D2': ('_xlfn.LET(_xlpm.x,B2,_xlpm.y,B3,_xlpm.x*_xlpm.y+LEN("x, _xlpm.y"))', 38), 'D3': ('_xlfn.LET(_xlpm.größe,B2,_xlpm.größe*2)', 8)}
DYN = [('E2:E5', '_xlfn.MAP(B2:B5,' + P % ('q', '_xlpm.q*2') + ')', [8, 14, 4, 18]), ('F2:F5', '_xlfn.SCAN(0,B2:B5,' + P % ('a', '_xlpm.v,_xlpm.a+_xlpm.v') + ')', [4, 11, 13, 22]),
       ('F6', P % ('a', '_xlop.b,IF(_xlfn.ISOMITTED(_xlpm.b),_xlpm.a,_xlpm.a+_xlpm.b)') + '(4)', [4]), ('G2', '_xlfn.REDUCE(1,B2:B5,' + P % ('t', '_xlpm.v,_xlpm.t*_xlpm.v') + ')', [504]), ('H2:H5', '_xlfn.BYROW(B2:C5,_xleta.SUM)', [5, 9, 5, 13]),
       ('G4', 'HYP(3,4)', [5]), ('I2:I4', '_xlfn.LET(_xlpm.f,' + P % ('n', '_xlpm.n^2') + ',_xlfn.MAKEARRAY(3,1,' + P % ('r', '_xlpm.c,_xlpm.f(_xlpm.r)+_xlpm.c') + '))', [2, 5, 10])]
if what == 'make':
    import xlsxwriter
    wb = xlsxwriter.Workbook(path); ws = wb.add_worksheet('List'); ws.write_row(0, 0, ['Item', 'Qty', 'Row'])
    for i, r in enumerate(ROWS): ws.write_row(i + 1, 0, r)
    for a, (f, v) in ONE.items(): ws.write_formula(a, '=' + f, None, v)
    for at, f, vals in DYN:
        ws.write_dynamic_array_formula(at if ':' in at else at + ':' + at, '=' + f, None, vals[0]); m = re.match(r'([A-Z])(\d+)', at)
        for i, v in enumerate(vals[1:], 1): ws.write(int(m[2]) - 1 + i, ord(m[1]) - 65, v)
    wb.define_name('Hyp', '=' + P % ('a', '_xlpm.b,SQRT(_xlpm.a^2+_xlpm.b^2)')); wb.close()
else:
    openpyxl.load_workbook(path); o = sprof_xlsx.dump(path); o['names'] = {k.upper(): v for k, v in o['names'].items()}; print(json.dumps(o))
