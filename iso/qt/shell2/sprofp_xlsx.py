#!/usr/bin/env python3
# 1.6.5 (plan-1.6.5 Part 17, item 5): a made-up workbook with lists taken apart and put together, as Excel stores it (_xlfn.
# before each function; those that fill cells as its array formulas). sprofp_t.js uses it. "make FILE"; "dump FILE" its
# formulas and values (openpyxl opens it too).
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import openpyxl, sprof_xlsx
what, path = sys.argv[1:3]
ROWS = [('Ada Lovelace', 4), ('Alan Turing', 7), ('Grace Hopper', 2)]   # A2:B4
ONE = {'C2': ('_xlfn.TEXTBEFORE(A2," ")', 'Ada'), 'C3': ('_xlfn.TEXTAFTER(A3,{" ",","},-1)', 'Turing')}
DYN = [('E2:F2', '_xlfn.TEXTSPLIT(A2," ")', [['Ada', 'Lovelace']]), ('E4:F5', '_xlfn.TAKE(_xlfn._xlws.SORT(A2:B4,2,-1),2)', [['Alan Turing', 7], ['Ada Lovelace', 4]]), ('E7:E8', '_xlfn.DROP(A2:A4,1)', [['Alan Turing'], ['Grace Hopper']]),
       ('H2:H7', '_xlfn.VSTACK(B2:B4,B2:B4*10)', [[4], [7], [2], [40], [70], [20]]), ('J2:K4', '_xlfn.HSTACK(B2:B4,_xlfn.CHOOSECOLS(A2:B4,2))', [[4, 4], [7, 7], [2, 2]]), ('J6:J8', '_xlfn.CHOOSEROWS(B2:B4,3,1,2)', [[2], [4], [7]]),
       ('M2:M4', '_xlfn.TOCOL(B2:B4,1)', [[4], [7], [2]]), ('O2:Q2', '_xlfn.TOROW(B2:B4)', [[4, 7, 2]]), ('O4:P5', '_xlfn.WRAPROWS(B2:B4,2,"")', [[4, 7], [2, '']]), ('O7:P8', '_xlfn.WRAPCOLS(B2:B4,2,0)', [[4, 2], [7, 0]]), ('S2:T3', '_xlfn.EXPAND(B2,2,2,"-")', [[4, '-'], ['-', '-']])]
if what == 'make':
    import xlsxwriter
    wb = xlsxwriter.Workbook(path); ws = wb.add_worksheet('List'); ws.write_row(0, 0, ['Name', 'Qty'])
    for i, r in enumerate(ROWS): ws.write_row(i + 1, 0, r)
    for a, (f, v) in ONE.items(): ws.write_formula(a, '=' + f, None, v)
    for at, f, vals in DYN:
        ws.write_dynamic_array_formula(at, '=' + f, None, vals[0][0]); m = re.match(r'([A-Z])(\d+)', at)
        for i, r in enumerate(vals):
            for j, v in enumerate(r):
                if i or j: (ws.write_string if isinstance(v, str) else ws.write)(int(m[2]) - 1 + i, ord(m[1]) - 65 + j, v)
    wb.close()
else: openpyxl.load_workbook(path); print(json.dumps(sprof_xlsx.dump(path)))
