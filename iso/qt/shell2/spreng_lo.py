#!/usr/bin/env python3
# 1.6.5 (plan-1.6.5 Part 17): the second reader. The worked-out results of spreng_ref.json from 1.6.5 on (index 1428 and
# after) put into .xlsx files and worked out by LibreOffice, compared with what spreng_ref.py says. LibreOffice is not
# Excel: where the two are known to differ, KNOWN says why, and spreng_ref.py follows Microsoft's page.
# python3 spreng_lo.py [FROM]     needs LibreOffice Calc, xlsxwriter and openpyxl
import datetime, json, os, re, subprocess, sys, tempfile, xlsxwriter, openpyxl
HERE = os.path.dirname(os.path.abspath(__file__)); START = int(sys.argv[1]) if len(sys.argv) > 1 else 1428
LISTS = 3334  # from here on (item 3) every formula is entered as an array formula, over as many cells as its result has
KNOWN = [
    (r'(FILTER|SORT|SORTBY|UNIQUE|SEQUENCE|RANDARRAY)\(', 'LibreOffice before 24.8 has none of them'), (r'^=@|#$', '@ and A1# are only how Excel shows them'),
    (r'(LET|LAMBDA|MAP|REDUCE|SCAN|BYROW|BYCOL|MAKEARRAY)\(', 'LibreOffice has LET from 24.8 on and none of the others'),
    (r'(TAKE|DROP|CHOOSECOLS|CHOOSEROWS|VSTACK|HSTACK|TOCOL|TOROW|WRAPROWS|WRAPCOLS|EXPAND|TEXTSPLIT|TEXTBEFORE|TEXTAFTER)\(', 'LibreOffice before 25.8 has none of them'),
    (r'(XMATCH|XLOOKUP)\(', 'LibreOffice before 24.8 has neither'),
    (r'^=AGGREGATE\((18|14),', 'an impossible k is #NUM! (Microsoft); LibreOffice says #VALUE!'), (r'^=AGGREGATE\(9,4,', 'the first error of the list; LibreOffice gives the last'),
    (r'^=ISFORMULA\(5\)', 'only a reference can be asked about'), (r'^=COUNTIF\(A1:A6,"1?\*"\)', 'a star matches text only (Microsoft); LibreOffice matches numbers too'),
    (r'^=NUMBERVALUE\("[^"]*"\)$', 'LibreOffice wants the separators given'), (r'^=UNICHAR\((0|55296)\)', 'no character: an error (Microsoft)'),
    (r'^=(TIME|DATE)VALUE\(', 'which texts are a date or a time depends on the language set; 12:60 is no time'), (r'^=WEEKNUM\(29581,15\)', 'the 53rd week; LibreOffice starts the next year in it'),
    (r'^=(WEEKNUM|WEEKDAY)\(46000,|^=YEAR\((-1|1E)|^=NETWORKDAYS(\.INTL\(46000,46010,8|\(1,1E)|^=WORKDAY\(46000,1E|^=FACT\(1E|^=YEARFRAC\(46000,46100,5', 'a number out of range is #NUM! (Microsoft)'),
    (r'^=PERCENTRANK(\.INC|\.EXC)?\(', 'cut to the digits asked for (0.555 on Microsoft\'s page); LibreOffice rounds up'), (r'^=MODE\(', 'of equally common values the first in the list (learn.microsoft.com/en-us/answers/questions/4809904); LibreOffice gives the smallest'),
    (r'^=FREQUENCY\((A1:A\d+,B1:B\d|\{1,2,2,3\})', 'a limit given twice counts at its first place; LibreOffice at its last'), (r'^=FREQUENCY\(.*H1:H3', 'an empty list (Microsoft); LibreOffice has an error'), (r'^=POISSON(\.DIST)?\(\d+,0,', 'only a mean below 0 is an error'),
    (r'^=TINV\(0\.999999|1E10|^=LOG10\(T\.INV', 'LibreOffice loses digits at such ends (scipy and closed forms agree with what is worked out)'), (r'^=LINEST\((F1:F4,A1:B4|\{0,0\})', 'a column that says nothing new is 0 (Microsoft); LibreOffice has an error'), (r'^=SLOPE\(A1:A4,\{', 'a row against a column of as many numbers'),
    (r'^=(GEOMEAN\(1,0|EXPON\.DIST\(-1)', 'an impossible number is #NUM!'), (r'^=SKEW\(0\.1', 'numbers all the same have no spread; LibreOffice shows what rounding left'), (r'^=Z\.TEST\(5,5,2', 'one number is enough where sigma is given'),
    # item 7. A third part says for which of LibreOffice's answers the reason holds
    (r'^=(IRR|RATE)\(', 'LibreOffice finds no rate or one of -100 % and below, where there is one', lambda g: str(g).startswith('#') or g <= -.9999999), (r'^=IRR\(\{-100,110\},-1\)', 'a guess of -100 % is no rate'),
    (r'^=IPMT\(0\.25,(59|60),60,', 'LibreOffice loses digits at the end of a long loan (exact fractions agree with what is worked out)', lambda g: abs(g + 9000.0137831) < 1e-6 or abs(g + 5000.0076491) < 1e-6),
    (r'^=XIRR\(A1:A5,B1:B5\)$', 'one payment and one return 93 days earlier: (20154/5051)^(365/93)-1 is 227.40', lambda g: abs(g - 186.88135) < 1e-4), (r'^=XIRR\(\{-5;6\},F1:F2\)|^=XNPV\(0\.1,\{TRUE', 'a text or TRUE is no date and no payment (Microsoft)'), (r'^=PMT\(0\.1,100000,', 'LibreOffice runs out of numbers'),
    (r'^=EFFECT\(0,', '#NUM! (Microsoft)'), (r'^=SYD\(100,10,5,(6|0)\)|^=VDB\(100,10,0,', 'no such year'), (r'^=VDB\(.*,,TRUE\)', 'LibreOffice does not take a factor left out'),
    # item 8, first half
    (r'^=(ROUND\()?CONVERT\(', 'LibreOffice has the older, shorter numbers for the pound, the light-year and others (Excel until 2007)', lambda g, w: isinstance(g, (int, float)) and isinstance(w, (int, float)) and abs(g - w) <= 2e-4 * abs(w)),
    (r'^=CONVERT\(.*"(Picapt\^?[23]?|p)"', 'LibreOffice does not know the unit'), (r'^=CONVERT\(.*"(flb|MTON|admkn)"', 'LibreOffice has another size for it: the foot-pound is 1.3558 J, 40 cubic feet are 1132.67 l, 6080 feet are 1853.184 m'),
    (r'^=CONVERT\(.*"(ly|ang)\^?[23]"', 'LibreOffice has a light-year of 9.460528E+15 m', lambda g, w: isinstance(g, (int, float)) and isinstance(w, (int, float)) and abs(g - w) <= 2e-4 * abs(w)),
    (r'^=SUMX[2M][MP]?Y2\(A1:A', 'a pair with an empty cell or a text in it is passed over (Microsoft); LibreOffice takes 0 or has an error'), (r'^=BIT[LR]SHIFT\(', 'above 2^48-1 is #NUM! (Microsoft)', lambda g, w: w == '#NUM!'), (r'^=BIT(AND|OR|XOR)\(', 'a part of a number is #NUM! (Microsoft)', lambda g, w: w == '#NUM!'),
    (r'ENCODEURL\(', 'a point and ~ stay (RFC 3986), and nothing stays nothing; LibreOffice changes both, or has an error', lambda g, w: str(g).startswith('#') or g.replace('%2E', '.').replace('%7E', '~') == w), (r'^=COMBINA\(0,0\)', 'nothing of nothing: one way'), (r'^=PERMUT\(0,', '#NUM! (Microsoft)'), (r'^=SECH?\(-?134217728', 'from 2^27 on #NUM! (Microsoft)'), (r'^=ROMAN\(499,(TRUE|FALSE)', 'TRUE is the usual way, FALSE the shortest'),
    (r'^=ARABIC\(" |^=ARABIC\("-M', 'spaces around it and a minus are allowed (Microsoft)'), (r'^=BIN2DEC\(TRUE', 'TRUE is no number here'), (r'^=(BASE\((7,2,256|9007199254740992)|SERIESSUM\(|MUNIT\(1000|ARABIC\("M{255,}")', 'LibreOffice sets no such limit, or another'), (r'^=CONVERT\(,', 'nothing is 0'), (r'^=DEC2BIN\(-', 'places is passed over below 0 (Microsoft)')]
# item 8, second half
KNOWN += [(r'^=SHEETS?\((A1(:B3)?|"[Ss]heet1")?\)', 'here every formula has a sheet of its own'), (r'^=\(A1,B1\)|^=AREAS\(\(A1,\(', 'several areas in a bracket: Excel has them as one reference (Microsoft: AREAS); alone in a cell it is an error'),
          (r'^=CELL\("(format|prefix|filename)"', "LibreOffice's own code for the usual format, an empty prefix and a file's address"), (r'^=INFO\("origin"|INFO\("release"', 'LibreOffice has no origin, and a version of its own')]
CALL = re.compile(r'^=D(?:SUM|AVERAGE|COUNTA?|GET|MAX|MIN|PRODUCT|STDEVP?|VARP?)\(.*,([A-Z])(\d+):([A-Z])(\d+)\)$')
def conditions(f, cells):
    """the cells of a database function's conditions, below their headings"""
    m = CALL.match(f)
    if not m: return None
    return {f'{chr(c)}{r}': cells.get(f'{chr(c)}{r}') for r in range(int(m[2]) + 1, int(m[4]) + 1) for c in range(ord(m[1]), ord(m[3]) + 1)}
def begins(f, cells):
    """a condition that is a text alone is met by what begins with it (Microsoft); LibreOffice wants a star for that"""
    q = conditions(f, cells)
    return cells if not q or 'A5:E11,3,A5' in f else {**cells, **{a: v + '*' for a, v in q.items() if isinstance(v, str) and v and v[0] not in '=<>' and not re.match(r'[$\d]', v)}}
def db_why(f, cells, got, w):
    q = conditions(f, cells)
    if q is None: return None
    rows = {}
    for a, v in q.items(): rows.setdefault(a[1:], []).append(v)
    if not q or 'A5:E5' in f: return 'headings alone are no list and no conditions'
    if any(all(v is None or v == '=""' for v in r) for r in rows.values()): return 'a row without a condition lets every record through (Microsoft); LibreOffice passes over it'
    if any(isinstance(v, bool) or isinstance(v, str) and v[0] == '=' and v[:2] != '="' for v in q.values()): return "a formula as condition (Microsoft: Filter by using advanced criteria), or an error in one; LibreOffice has none of it"
    if re.match('=D(VAR|STDEV)\\(', f) and w == '#DIV/0!': return 'one number is no sample (LibreOffice\'s own VAR says so too)'
    if '{"Profit"' in f: return 'a list of fields'
    if re.match(r'=DCOUNT\(A8:D\d+,,', f) and w == len([1 for a in cells if a[0] == 'A' and int(a[1:]) > 8]) and got == w - 1 and len([1 for a in cells if int(a[1:]) > 8]) < 4 * w: return 'with no field asked for LibreOffice leaves out a record with an empty cell'
    if '~App' in q.values(): return '~ stands before * ? and ~ (Microsoft), before a letter it is itself'
    return 'an error in the list' if '=1/0' in cells.values() else None
STATS = 7278  # from here on (item 6) another error than ours is no difference: LibreOffice says #VALUE! for most of Excel's #NUM!, #N/A and #DIV/0!
rows_of = lambda w: w['m'] if isinstance(w, dict) and 'm' in w else [[w]]
cases = []
for i, c in enumerate(json.load(open(os.path.join(HERE, 'spreng_ref.json')))[START:], START):
    f, want, cells, view = (c + [None])[:4]
    if f == '=COMBIN(1E+300,1E+299)': continue  # LibreOffice counts up to it, and never ends
    f = f.replace('ENCODEURL(', '_xlfn.ENCODEURL(')  # XlsxWriter does not mark it
    # a file cannot say which hidden rows are a filter's without the filter: every row out of view is hidden by hand here,
    # so only the totals that leave out both kinds are compared
    if view and not re.match(r'=SUBTOTAL\(1\d\d,|=AGGREGATE', f): continue
    if view and any('SUBTOTAL(9' in str(v) for v in cells.values()) and re.match(r'=AGGREGATE\(\d+,[45]', f): continue
    cases.append((i, f, want, cells, view))
bad = known = 0
with tempfile.TemporaryDirectory() as d:
    # every formula worked out anew on opening: the file says it is Excel's, whose saved values LibreOffice would otherwise trust
    os.makedirs(os.path.join(d, 'prof/user')); open(os.path.join(d, 'prof/user/registrymodifications.xcu'), 'w').write('<?xml version="1.0" encoding="UTF-8"?><oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="OOXMLRecalcMode" oor:op="fuse"><value>0</value></prop></item></oor:items>')
    for n in range(0, len(cases), 400):
        part = cases[n:n + 400]; p = os.path.join(d, f'in{n}.xlsx'); wb = xlsxwriter.Workbook(p, {'use_future_functions': True})
        for i, f, want, cells, view in part:
            ws = wb.add_worksheet(f's{i}'); ws.write_formula('Z99', f) if i < LISTS else ws.write_array_formula(98, 25, 97 + len(rows_of(want)), 24 + len(rows_of(want)[0]), '{' + f + '}')
            for a, v in begins(f, cells).items(): (ws.write_formula if str(v).startswith('=') else ws.write)(a, v)
            for r in (view['f'] + view['h'] if view else []): ws.set_row(r - 1, None, None, {'hidden': True})
        wb.close()
        subprocess.run(['soffice', f'-env:UserInstallation=file://{d}/prof', '--headless', '--convert-to', 'xlsx', '--outdir', os.path.join(d, 'out'), p], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=600)
        out = openpyxl.load_workbook(os.path.join(d, 'out', os.path.basename(p)), data_only=True)
        for i, f, want, cells, view in part:
            same = True
            for r, row in enumerate(rows_of(want)):
                for c, w in enumerate(row):
                    got = out[f's{i}'].cell(99 + r, 26 + c).value; is_e = isinstance(w, dict); w = w['e'] if isinstance(w, dict) else w
                    if i >= STATS and is_e and str(got).startswith('#'): continue
                    if isinstance(got, datetime.datetime): got = (got - datetime.datetime(1899, 12, 30)).days
                    if not (abs(got - w) <= 1e-9 * max(1, abs(w)) if isinstance(w, (int, float)) and isinstance(got, (int, float)) else (got or '') == w): same = False; break
                if not same: break
            if same: continue
            why = next((k[1] for k in KNOWN if re.search(k[0], f) and (len(k) < 3 or k[2](*(got, w)[:k[2].__code__.co_argcount]))), None)
            why = why or db_why(f, cells, got, w)
            if why: known += 1
            else: bad += 1; print('DIFFERS', i, f, 'worked out:', w, 'LibreOffice:', got, json.dumps(cells)[:200])
print(f'{len(cases) - bad - known} of {len(cases)} as LibreOffice gives them, {known} known to differ, {bad} not known'); sys.exit(1 if bad else 0)
