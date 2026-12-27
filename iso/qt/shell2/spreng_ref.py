#!/usr/bin/env python3
# 1.4.5: reference results for SpreadsheetPro's formula engine, worked out here in Python with Excel's rules (round half
# away from zero, MOD takes the divisor's sign, sample STDEV, inclusive PERCENTILE, the 1900 date serials, …).
# Writes spreng_ref.json: [[formula, expected, cells, rows out of view], …]; an error is {"e": "#N/A"}, rows out of view
# are {"f": [rows a filter hides], "h": [rows hidden by hand]}, counted from 1. spreng_ref_t.js checks the engine against it.
import json, math, random, datetime, statistics, os
random.seed(1450)
cases = []
def add(f, v, cells=None, view=None): cases.append([f, v, cells or {}] + ([view] if view else []))
err = lambda e: {'e': e}
EPOCH = datetime.date(1899, 12, 30)
serial = lambda d: (d - EPOCH).days
def xround(x, n=0):
    m = 10 ** n; y = abs(x) * m; r = math.floor(y + 0.5 + 1e-9)
    return math.copysign(r / m, x) if r else 0.0
# ---- arithmetic and precedence (Excel: unary minus binds tighter than ^, ^ is left to right) ----
for _ in range(90):
    a, b, c = random.randint(-20, 20), random.randint(1, 12), random.randint(-9, 9)
    k = random.randrange(6)
    if k == 0: add(f'={a}+{b}*{c}', a + b * c)
    elif k == 1: add(f'=({a}+{b})*{c}', (a + b) * c)
    elif k == 2: add(f'={a}/{b}', a / b)
    elif k == 3: add(f'={b}^2-{a}', b ** 2 - a)
    elif k == 4: add(f'=-{b}^2', (-b) ** 2)
    else: add(f'={a}*{b}%', a * b / 100)
add('=2^3^2', 64); add('=10-2-3', 5); add('=100/10/5', 2); add('="a"&1+2', 'a3'); add('=1+2&"x"', '3x')
for t, v in [('=1=1', True), ('=1<>1', False), ('="b">"A"', True), ('=2<10', True), ('="2"<"10"', False), ('=TRUE>1', True), ('="x"<1', False)]: add(t, v)
# ---- rounding ----
for _ in range(70):
    x = round(random.uniform(-1000, 1000), random.randint(1, 5)); n = random.randint(-2, 3)
    add(f'=ROUND({x},{n})', xround(x, n))
    m = 10 ** n
    if random.random() < .5: add(f'=ROUNDUP({x},{n})', math.copysign(math.ceil(abs(x) * m - 1e-9) / m, x) if x else 0.0)
    else: add(f'=ROUNDDOWN({x},{n})', math.copysign(math.floor(abs(x) * m + 1e-9) / m, x) if x else 0.0)
for x in [2.5, -2.5, 0.5, 1.005, 2.675, -0.5, 123.455]: add(f'=ROUND({x},{2 if x in (1.005, 2.675, 123.455) else 0})', xround(x, 2 if x in (1.005, 2.675, 123.455) else 0))
for _ in range(40):
    a = random.randint(-50, 50); b = random.choice([-7, -3, 2, 3, 5, 8])
    add(f'=MOD({a},{b})', a - b * math.floor(a / b))
    x = round(random.uniform(-50, 50), 2); add(f'=INT({x})', math.floor(x)); add(f'=TRUNC({x})', math.trunc(x))
for _ in range(20):
    x = round(random.uniform(0.1, 99), 3); add(f'=SQRT({x})', math.sqrt(x)); add(f'=LN({x})', math.log(x)); add(f'=LOG10({x})', math.log10(x))
    add(f'=ABS(-{x})', x); add(f'=EXP({x/20:.3f})', math.exp(round(x / 20, 3)))
for a, b in [(12, 18), (35, 21), (7, 5)]: add(f'=GCD({a},{b})', math.gcd(a, b)); add(f'=LCM({a},{b})', a * b // math.gcd(a, b))
for n in range(0, 11): add(f'=FACT({n})', math.factorial(n))
for x, s in [(2.1, .5), (7.3, 2), (-2.5, 1)]: add(f'=CEILING({x},{s})', math.ceil(x / s - 1e-12) * s)
# ---- statistics over a column of numbers ----
for t in range(12):
    n = random.randint(3, 12); vals = [random.randint(-20, 99) for _ in range(n)]; cells = {f'A{i+1}': v for i, v in enumerate(vals)}; r = f'A1:A{n}'
    add(f'=SUM({r})', sum(vals), cells); add(f'=AVERAGE({r})', sum(vals) / n, cells); add(f'=MEDIAN({r})', statistics.median(vals), cells)
    add(f'=MIN({r})', min(vals), cells); add(f'=MAX({r})', max(vals), cells); add(f'=COUNT({r})', n, cells)
    add(f'=STDEV({r})', statistics.stdev(vals), cells); add(f'=STDEVP({r})', statistics.pstdev(vals), cells); add(f'=VAR({r})', statistics.variance(vals), cells); add(f'=VARP({r})', statistics.pvariance(vals), cells)
    k = random.randint(1, n); add(f'=LARGE({r},{k})', sorted(vals, reverse=True)[k - 1], cells); add(f'=SMALL({r},{k})', sorted(vals)[k - 1], cells)
    p = random.choice([0, .1, .25, .5, .9, 1]); s = sorted(vals); pos = p * (n - 1); i = int(pos); add(f'=PERCENTILE({r},{p})', s[i] + (pos - i) * (s[i + 1] - s[i]) if i + 1 < n else s[i], cells)
    th = random.randint(0, 50); add(f'=COUNTIF({r},">{th}")', sum(v > th for v in vals), cells); add(f'=SUMIF({r},"<={th}")', sum(v for v in vals if v <= th), cells)
    x = vals[0]; add(f'=RANK({x},{r})', 1 + sum(v > x for v in vals), cells)
# ---- logic ----
for _ in range(20):
    a, b = random.randint(0, 9), random.randint(0, 9)
    add(f'=IF({a}>{b},"big","small")', 'big' if a > b else 'small'); add(f'=AND({a}>2,{b}<7)', a > 2 and b < 7); add(f'=OR({a}=0,{b}=0)', a == 0 or b == 0)
    add(f'=IFS({a}>=8,"A",{a}>=5,"B",TRUE,"C")', 'A' if a >= 8 else 'B' if a >= 5 else 'C'); add(f'=CHOOSE({a%3+1},"x","y","z")', 'xyz'[a % 3])
add('=IFERROR(1/0,"none")', 'none'); add('=XOR(TRUE,FALSE,TRUE)', False); add('=NOT(0)', True); add('=SWITCH(3,1,"a",3,"c","?")', 'c')
# ---- text ----
words = ['apple', 'Banana split', '  extra   spaces  ', 'MiXeD CaSe', 'rudolf os', 'a,b,c', 'x']
for w in words:
    q = '"' + w.replace('"', '""') + '"'
    add(f'=LEN({q})', len(w)); add(f'=UPPER({q})', w.upper()); add(f'=LOWER({q})', w.lower()); add(f'=TRIM({q})', ' '.join(w.split()))
    add(f'=LEFT({q},3)', w[:3]); add(f'=RIGHT({q},2)', w[-2:]); add(f'=MID({q},2,3)', w[1:4]); add(f'=REPT({q},2)', w * 2)
    add(f'=PROPER({q})', ''.join(c.upper() if i == 0 or not w[i - 1].isalpha() else c.lower() for i, c in enumerate(w)))
    add(f'=SUBSTITUTE({q},"a","@")', w.replace('a', '@')); add(f'=EXACT({q},UPPER({q}))', w == w.upper())
add('=FIND("o","rudolf os")', 4); add('=SEARCH("OS","rudolf os")', 8); add('=CONCAT("a","b",1)', 'ab1'); add('=TEXTJOIN("-",TRUE,"a","","b")', 'a-b'); add('=VALUE("3.5")', 3.5)
for x, f, out in [(1234.567, '0.00', '1234.57'), (1234.567, '#,##0', '1,235'), (0.256, '0%', '26%'), (-5, '0.0', '-5.0'), (0.5, '0.0%', '50.0%'), (1e6, '#,##0.00', '1,000,000.00')]: add(f'=TEXT({x},"{f}")', out)
# ---- dates ----
for _ in range(40):
    d = datetime.date(random.randint(1950, 2060), random.randint(1, 12), random.randint(1, 28)); s = serial(d)
    add(f'=DATE({d.year},{d.month},{d.day})', s); add(f'=YEAR({s})', d.year); add(f'=MONTH({s})', d.month); add(f'=DAY({s})', d.day)
    add(f'=WEEKDAY({s})', (d.isoweekday() % 7) + 1); add(f'=WEEKDAY({s},2)', d.isoweekday())
    m = random.randint(-30, 30); y, mo = divmod(d.month - 1 + m, 12); last = (datetime.date(d.year + y + (mo + 1) // 12, (mo + 1) % 12 + 1, 1) - datetime.timedelta(days=1)).day
    add(f'=EDATE({s},{m})', serial(datetime.date(d.year + y, mo + 1, min(d.day, last)))); add(f'=EOMONTH({s},{m})', serial(datetime.date(d.year + y, mo + 1, last)))
    e = d + datetime.timedelta(days=random.randint(0, 3000)); se = serial(e)
    add(f'=DATEDIF({s},{se},"D")', se - s); months = (e.year - d.year) * 12 + e.month - d.month - (1 if e.day < d.day else 0); add(f'=DATEDIF({s},{se},"M")', months); add(f'=DATEDIF({s},{se},"Y")', months // 12)
for _ in range(15):
    d = datetime.date(2026, random.randint(1, 12), random.randint(1, 28)); e = d + datetime.timedelta(days=random.randint(0, 60))
    add(f'=NETWORKDAYS({serial(d)},{serial(e)})', sum(1 for i in range((e - d).days + 1) if (d + datetime.timedelta(days=i)).weekday() < 5))
for h, m, s in [(0, 0, 0), (12, 30, 15), (23, 59, 59), (6, 5, 4)]: add(f'=TIME({h},{m},{s})', (h * 3600 + m * 60 + s) / 86400); add(f'=HOUR(TIME({h},{m},{s}))', h); add(f'=MINUTE(TIME({h},{m},{s}))', m)
# ---- finance (closed forms) ----
for _ in range(15):
    r = random.choice([.03, .045, .06, .08]) / 12; n = random.choice([12, 36, 60, 360]); pv = random.choice([1000, 25000, 200000])
    f_ = (1 + r) ** n; add(f'=PMT({r},{n},{pv})', -(r * pv * f_) / (f_ - 1))
    p = -round(random.uniform(50, 900), 2); add(f'=FV({r},{n},{p})', -(p * (f_ - 1) / r)); add(f'=PV({r},{n},{p})', -(p * (f_ - 1) / r) / f_)
for rate, flows in [(.1, [-10000, 3000, 4200, 6800]), (.05, [100, 200, 300]), (.08, [-500, 200, 200, 200])]:
    add(f'=NPV({rate},{",".join(map(str, flows))})', sum(v / (1 + rate) ** (i + 1) for i, v in enumerate(flows)))
# ---- lookups over a generated table ----
names = ['Ann', 'Bo', 'Cy', 'Di', 'Ed', 'Flo', 'Gus', 'Hal']
cells = {}
for i, n in enumerate(names): cells[f'A{i+1}'] = n; cells[f'B{i+1}'] = (i + 1) * 10; cells[f'C{i+1}'] = n.lower() + '@x'
for i, n in enumerate(names):
    add(f'=VLOOKUP("{n}",A1:C8,3,FALSE)', n.lower() + '@x', cells); add(f'=MATCH("{n}",A1:A8,0)', i + 1, cells); add(f'=INDEX(B1:B8,{i+1})', (i + 1) * 10, cells)
    add(f'=XLOOKUP({(i+1)*10},B1:B8,A1:A8)', n, cells); add(f'=VLOOKUP({(i+1)*10+5},B1:C8,2)', names[i].lower() + '@x', cells)
# ==== 1.6.5 (plan-1.6.5 Part 17, item 2) ====
# ---- SUBTOTAL and AGGREGATE: Microsoft's pages for the two functions; the totals are Python's statistics module's ----
def pct_inc(v, k): s = sorted(v); p = k * (len(s) - 1); i = int(p); return s[i] + (p - i) * (s[i + 1] - s[i]) if i + 1 < len(s) else s[i]
def pct_exc(v, k):
    s = sorted(v); n = len(s); p = k * (n + 1)
    if not 0 < k < 1 or p < 1 or p > n: return err('#NUM!')
    i = int(p); return s[i - 1] + (p - i) * (s[i] - s[i - 1]) if i < n else s[i - 1]
def mode(v):
    n = {x: v.count(x) for x in v}; m = max(n.values(), default=0); return next(x for x in v if n[x] == m) if m > 1 else err('#N/A')
def tot(n, nums, allv):
    if n == 2: return len(nums)
    if n == 3: return len(allv)
    if n == 9: return sum(nums)
    if n in (4, 5, 6): return (max(nums) if n == 4 else min(nums) if n == 5 else math.prod(nums)) if nums else 0
    if n == 12: return statistics.median(nums) if nums else err('#NUM!')
    if n == 13: return mode(nums)
    if n == 1: return sum(nums) / len(nums) if nums else err('#DIV/0!')
    need = {7: 2, 10: 2, 8: 1, 11: 1}[n]
    if len(nums) < need: return err('#DIV/0!')
    return {7: statistics.stdev, 8: statistics.pstdev, 10: statistics.variance, 11: statistics.pvariance}[n](nums)
is_n = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
for t in range(10):
    n = random.randint(6, 14); vals = [random.choice([random.randint(-20, 60), random.randint(1, 9), 'text', None]) if random.random() < .5 else random.randint(-9, 30) for _ in range(n)]
    rows = list(range(1, n + 1)); fl = sorted(random.sample(rows, random.randint(0, n // 2))); hd = sorted(random.sample(rows, random.randint(0, n // 3)))
    # a total in the middle and one at the end, which another total does not count twice
    mid = random.randint(2, n - 1); cells = {f'A{r}': v for r, v in zip(rows, vals) if v is not None and r != mid}; cells[f'A{mid}'] = f'=SUBTOTAL(9,A1:A{mid-1})'; view = {'f': fl, 'h': hd}
    see = lambda filt, hand: [v for r, v in zip(rows, vals) if v is not None and r != mid and not (filt and r in fl) and not (hand and r in hd)]
    midv = sum(v for r, v in zip(rows, vals) if r < mid and is_n(v) and r not in fl)
    for k in range(1, 12):
        for hand in (False, True):
            a = see(True, hand); add(f'=SUBTOTAL({k + 100 * hand},A1:A{n})', tot(k, [v for v in a if is_n(v)], a), cells, view)
    for k in range(1, 20):
        for o in (0, 1, 4, 5):   # AGGREGATE has no option for the filter alone: "hidden rows" are both kinds
            a = see(o & 1, o & 1)
            if o >= 4 and not (o & 1 and (mid in fl or mid in hd)): a = a + [midv]
            nums = [v for v in a if is_n(v)]
            if k <= 13:
                if k == 13 and len({x for x in nums if nums.count(x) == max(map(nums.count, nums))}) > 1: continue   # several modes: which comes first is the list's order, tested below
                want = tot(k, nums, a); kk = ''
            else:
                q = random.choice([1, 2, 3]) if k != 16 and k != 18 else random.choice([.1, .25, .5, .8]); kk = f',{q}'
                want = err('#NUM!') if not nums else (sorted(nums, reverse=k == 14)[q - 1] if q <= len(nums) else err('#NUM!')) if k < 16 else pct_inc(nums, q if k == 16 else q / 4) if k < 18 else pct_exc(nums, q if k == 18 else q / 4)
            add(f'=AGGREGATE({k},{o},A1:A{n}{kk})', want, cells, view)
E_ = {'A1': 5, 'A2': '=1/0', 'A3': 7, 'A4': '=NA()', 'A5': 2, 'B1': 1, 'B2': 1, 'B3': 0, 'B4': 1, 'B5': 1}
for o in (2, 3, 6, 7): add(f'=AGGREGATE(9,{o},A1:A5)', 14, E_); add(f'=AGGREGATE(14,{o},A1:A5,2)', 5, E_); add(f'=AGGREGATE(1,{o},A1:A5,B1:B5)', 18 / 8, E_)
for f, w in [('=AGGREGATE(9,4,A1:A5)', '#DIV/0!'), ('=SUBTOTAL(9,A1:A5)', '#DIV/0!'), ('=SUBTOTAL(12,A1:A5)', '#VALUE!'), ('=SUBTOTAL(0,A1:A5)', '#VALUE!'), ('=SUBTOTAL(112,A1:A5)', '#VALUE!'), ('=AGGREGATE(20,6,A1:A5,1)', '#VALUE!'), ('=AGGREGATE(9,8,A1:A5)', '#VALUE!'), ('=AGGREGATE(14,6,A1:A5)', '#VALUE!'), ('=AGGREGATE(14,6,A1:A5,9)', '#NUM!')]: add(f, err(w), E_)
add('=SUBTOTAL(2,A1:A5)', 3, E_); add('=SUBTOTAL(3,A1:A5)', 5, E_)
add('=AGGREGATE(14,6,A1:A5/(B1:B5=1),1)', 5, E_); add('=AGGREGATE(15,6,A1:A5/(A1:A5>2),1)', 5, E_); add('=AGGREGATE(15,6,ROW(A1:A5)/(A1:A5>4),2)', 3, E_)
add('=PRODUCT(C1:C3)', 0); add('=COUNTA(A1:A3)', 2, {'A1': '=""', 'A2': 'x'})
# ---- lists worked through value by value (worked out by hand from the lists) ----
who = ['Ann', 'Bo', 'Ann', 'Cy', 'Bo', 'Ann']; amt = [10, 20, 30, 40, 50, 60]; day = [datetime.date(2026, m, 5) for m in (1, 1, 2, 2, 3, 1)]
L = {}
for i in range(6): L[f'A{i+1}'] = who[i]; L[f'B{i+1}'] = amt[i]; L[f'C{i+1}'] = serial(day[i])
S = lambda c: sum(a for a, w, d in zip(amt, who, day) if c(a, w, d))
for f, w in [('=SUMPRODUCT((A1:A6="Ann")*B1:B6)', S(lambda a, w, d: w == 'Ann')), ('=SUMPRODUCT(--(A1:A6="bo"),B1:B6)', S(lambda a, w, d: w == 'Bo')), ('=SUMPRODUCT((A1:A6="Ann")*(B1:B6>10)*B1:B6)', S(lambda a, w, d: w == 'Ann' and a > 10)),
             ('=SUMPRODUCT((MONTH(C1:C6)=1)*B1:B6)', S(lambda a, w, d: d.month == 1)), ('=SUMPRODUCT(((A1:A6="Ann")+(A1:A6="Cy"))*B1:B6)', S(lambda a, w, d: w in ('Ann', 'Cy'))), ('=SUMPRODUCT(1/COUNTIF(A1:A6,A1:A6))', len(set(who))),
             ('=SUMPRODUCT(--ISNUMBER(SEARCH("n",A1:A6)))', sum('n' in x.lower() for x in who)), ('=SUMPRODUCT(LARGE(B1:B6,ROW(1:3)))', 150), ('=SUMPRODUCT(LARGE(B1:B6,{1,2}))', 110), ('=SUMPRODUCT(IF(B1:B6>30,B1:B6,0))', 150), ('=SUMPRODUCT(LEN(A1:A6))', sum(map(len, who))),
             ('=SUMPRODUCT(B1:B6*2)', 420), ('=SUMPRODUCT(-B1:B6)', -210), ('=SUMPRODUCT(B1:B6*10%)', 21), ('=SUMPRODUCT(B:B,B:B)', sum(a * a for a in amt)), ('=SUMPRODUCT((A:A="Ann")*B:B)', 100), ('=SUMPRODUCT(B1:B2*{1,10})', 330), ('=SUMPRODUCT(ISTEXT(A1:B6)*1)', 6),
             ('=LOOKUP(2,1/(A1:A6="Ann"),B1:B6)', 60), ('=LOOKUP(2,1/(B1:B9<>""),B1:B9)', 60), ('=SUMPRODUCT(B1:B6,A1:A3)', err('#VALUE!')), ('=SUMPRODUCT(SUMIF(A1:A6,{"Ann","Bo"},B1:B6))', 170)]: add(f, w, L)
# ---- LOOKUP, XMATCH, and a sorted list with empty cells after it ----
G = {'A1': 0, 'A2': 60, 'A3': 70, 'A4': 80, 'A5': 90, 'B1': 'F', 'B2': 'D', 'B3': 'C', 'B4': 'B', 'B5': 'A', 'D1': 'b', 'E1': 'd', 'F1': 'f', 'D2': 1, 'E2': 2, 'F2': 3}
for x in (0, 59, 60, 69.5, 75, 80, 100):
    i = max(k for k in range(5) if [0, 60, 70, 80, 90][k] <= x); g = 'FDCBA'[i]
    add(f'=LOOKUP({x},A1:A5,B1:B5)', g, G); add(f'=LOOKUP({x},A1:B5)', g, G); add(f'=MATCH({x},A1:A20)', i + 1, G); add(f'=VLOOKUP({x},A1:B20,2)', g, G); add(f'=LOOKUP({x},A1:A20,B1:B20)', g, G); add(f'=XMATCH({x},A1:A5,-1)', i + 1, G)
    up = next((k + 1 for k in range(5) if [0, 60, 70, 80, 90][k] >= x), None); add(f'=XMATCH({x},A1:A5,1)', up or err('#N/A'), G)
for f, w in [('=LOOKUP(-1,A1:A5,B1:B5)', err('#N/A')), ('=LOOKUP("e",D1:F2)', 2), ('=LOOKUP("a",D1:F2)', err('#N/A')), ('=LOOKUP("zz",D1:F1,D2:F2)', 3), ('=XMATCH("D",D1:F1)', 2), ('=XMATCH("?",D1:F1,2,-1)', 3), ('=XMATCH("q",D1:F1)', err('#N/A')), ('=XMATCH(60,A1:B5)', err('#VALUE!')), ('=XMATCH(60,A1:A5,5)', err('#VALUE!')), ('=XMATCH("60",A1:A5)', err('#N/A')), ('=XLOOKUP(5,D1:F1,D2:F2,"none",1)', 'none')]: add(f, w, G)
add('=XMATCH(4,A1:A5,0,-1)', 4, {'A1': 4, 'A2': 4, 'A3': 1, 'A4': 4}); add('=XMATCH(4,A1:A5)', 1, {'A1': 4, 'A2': 4, 'A3': 1, 'A4': 4})
# ---- values and errors looked at ----
I = {'A1': 'x', 'A2': 5, 'A3': '=A2*2', 'A4': '=1/0', 'A5': True}
for f, w in [('=ISNONTEXT(A1)', False), ('=ISNONTEXT(A2)', True), ('=ISNONTEXT(B9)', True), ('=ISNONTEXT(A4)', True), ('=ISTEXT(A4)', False), ('=ISNUMBER(A4)', False), ('=ISBLANK(A4)', False), ('=ISLOGICAL(A5)', True), ('=ISNUMBER(MATCH("q",A1:A3,0))', False), ('=ISNUMBER(SEARCH("q","abc"))', False), ('=IF(ISNUMBER(SEARCH("b","abc")),"has","no")', 'has'),
             ('=ISFORMULA(A3)', True), ('=ISFORMULA(A2)', False), ('=ISFORMULA(B9)', False), ('=ISFORMULA(5)', err('#VALUE!')), ('=FORMULATEXT(A3)', '=A2*2'), ('=FORMULATEXT(A2)', err('#N/A')), ('=FORMULATEXT(B9)', err('#N/A'))]: add(f, w, I)
# ---- wildcards: only text matches them, ~ takes a star as itself (Microsoft's page for COUNTIF) ----
W = {'A1': 'apple', 'A2': 'a*b', 'A3': 12, 'A5': 'axb', 'A6': 'Apple pie'}
for f, w in [('=COUNTIF(A1:A6,"*")', 4), ('=COUNTIF(A1:A6,"1*")', 0), ('=COUNTIF(A1:A6,"a~*b")', 1), ('=COUNTIF(A1:A6,"a?b")', 2), ('=COUNTIF(A1:A6,"apple*")', 2), ('=COUNTIF(A1:A6,"*e*e")', 1), ('=COUNTIF(A1:A6,"<>a*")', 2), ('=MATCH("a~*b",A1:A6,0)', 2), ('=SEARCH("p*p","Apple pie")', 2), ('=SEARCH("~*","a*b")', 2), ('=SEARCH("e?p","Apple pie")', 5)]: add(f, w, W)
# ---- numbers and characters (Microsoft's pages' own examples among them) ----
for a, w in [('"2.500,27",",","."', 2500.27), ('"3.5%"', .035), ('"3 000"', 3000), ('""', 0), ('"9%%"', .0009), ('"1,234.5"', 1234.5), ('"-1.234,5",",","."', -1234.5), ('"1.2.3"', err('#VALUE!')), ('"1.2,3"', err('#VALUE!')), ('"abc"', err('#VALUE!')), ('"1e3"', 1000)]: add(f'=NUMBERVALUE({a})', w)
for n in (66, 32, 233, 8364, 128512): add(f'=UNICHAR({n})', chr(n)); add(f'=UNICODE("{chr(n)}x")', n)
add('=UNICHAR(0)', err('#VALUE!')); add('=UNICHAR(55296)', err('#N/A')); add('=UNICHAR(1114112)', err('#VALUE!')); add('=UNICODE("")', err('#VALUE!'))
for t in range(6):
    v = [random.randint(1, 6) for _ in range(8)]; c = {f'A{i+1}': x for i, x in enumerate(v)}; x = random.choice(v)
    for asc in (0, 1): add(f'=RANK.AVG({x},A1:A8,{asc})', statistics.mean(i + 1 for i, y in enumerate(sorted(v, reverse=not asc)) if y == x), c)
add('=RANK.AVG(9,A1:A2)', err('#N/A'), {'A1': 1, 'A2': 2})
# ---- dates and times ----
for a, h, m, s in [('2:24 AM', 2, 24, 0), ('18:45', 18, 45, 0), ('6:35:30 PM', 18, 35, 30), ('12:00 AM', 0, 0, 0), ('12:15 PM', 12, 15, 0), ('22-Aug-2008 6:35 AM', 6, 35, 0), ('25:30', 1, 30, 0), ('2026-12-26', 0, 0, 0)]: add(f'=TIMEVALUE("{a}")', (h * 3600 + m * 60 + s) / 86400)
for a in ('noon', '12:60', '13:00 PM', ''): add(f'=TIMEVALUE("{a}")', err('#VALUE!'))
D = datetime.date
for a, d in [('8/22/2011', D(2011, 8, 22)), ('22-MAY-2011', D(2011, 5, 22)), ('2011/02/23', D(2011, 2, 23)), ('May 5, 2024', D(2024, 5, 5)), ('29 February 2024', D(2024, 2, 29)), ('1/2/26', D(2026, 1, 2))]: add(f'=DATEVALUE("{a}")', serial(d))
for a in ('2026-02-30', '13/1/2026', '5-Foo-2026'): add(f'=DATEVALUE("{a}")', err('#VALUE!'))
add('=VALUE("6:00 PM")', .75); add('="12:00"+0', .5)
for _ in range(40):
    d = D(random.randint(1950, 2060), random.choice([1, 12, random.randint(1, 12)]), random.randint(1, 28)) + datetime.timedelta(days=random.randint(0, 6)); s = serial(d)
    add(f'=ISOWEEKNUM({s})', d.isocalendar()[1]); add(f'=WEEKNUM({s},21)', d.isocalendar()[1])
    t = random.choice([1, 2, 11, 12, 13, 14, 15, 16, 17]); first = {1: 6, 2: 0, 17: 6}.get(t, t - 11)   # the weekday a week starts on, Monday 0
    n = 1; x = D(d.year, 1, 1)
    while x < d:
        x += datetime.timedelta(days=1)
        if x.weekday() == first: n += 1
    add(f'=WEEKNUM({s},{t})', n); add(f'=WEEKDAY({s},{t if t > 2 else 11})', (d.weekday() - ((t if t > 2 else 11) - 11)) % 7 + 1)
add('=WEEKNUM(46000,9)', err('#NUM!')); add('=WEEKDAY(46000,18)', err('#NUM!')); add('=YEAR(-1)', err('#NUM!')); add('=YEAR(1E+12)', err('#NUM!'))
KIND = {1: (5, 6), 2: (6, 0), 3: (0, 1), 4: (1, 2), 5: (2, 3), 6: (3, 4), 7: (4, 5), 11: (6,), 12: (0,), 13: (1,), 14: (2,), 15: (3,), 16: (4,), 17: (5,)}
one = datetime.timedelta(days=1)
for _ in range(60):
    a = D(2026, random.randint(1, 12), random.randint(1, 28)); b = a + datetime.timedelta(days=random.randint(-40, 90)); hol = sorted({a + datetime.timedelta(days=random.randint(0, 40)) for _ in range(4)}); c = {f'H{i+1}': serial(h) for i, h in enumerate(hol)}
    if random.random() < .6: k = random.choice(list(KIND)); off = KIND[k]; w = str(k)
    else: off = tuple(i for i in range(7) if random.random() < .4)[:5]; w = '"' + ''.join('1' if i in off else '0' for i in range(7)) + '"'
    lo, hi = min(a, b), max(a, b); n = sum(1 for i in range((hi - lo).days + 1) if (lo + one * i).weekday() not in off and lo + one * i not in hol)
    add(f'=NETWORKDAYS.INTL({serial(a)},{serial(b)},{w},H1:H4)', n if b >= a else -n, c)
    k = random.randint(-30, 60); x = a; left = abs(k)
    while left:
        x += one if k > 0 else -one
        if x.weekday() not in off and x not in hol: left -= 1
    add(f'=WORKDAY.INTL({serial(a)},{k},{w},H1:H4)', serial(x), c)
for f, w in [('=NETWORKDAYS.INTL(46000,46010,"1111111")', 0), ('=WORKDAY.INTL(46000,5,"1111111")', err('#VALUE!')), ('=NETWORKDAYS.INTL(46000,46010,8)', err('#NUM!')), ('=NETWORKDAYS.INTL(46000,46010,"01")', err('#VALUE!')), ('=WORKDAY(46000,1E+9)', err('#NUM!')), ('=NETWORKDAYS(1,1E+12)', err('#NUM!')), ('=FACT(1E+12)', err('#NUM!')), ('=FACT(170)', float(math.factorial(170)))]: add(f, w)
# YEARFRAC: Microsoft's page's three examples, and its rules as David A. Wheeler worked them out ("YEARFRAC function
# implementation by Microsoft Excel", 2008), here with datetime. DAYS360: the same page's examples and rule.
a, b = D(2012, 1, 1), D(2012, 7, 30)
for basis, w in [('', .58055556), (',1', .57650273), (',3', .57808219)]: add(f'=ROUND(YEARFRAC({serial(a)},{serial(b)}{basis}),8)', w)
for a, b, w in [(D(2011, 1, 30), D(2011, 2, 1), 1), (D(2011, 1, 1), D(2011, 12, 31), 360), (D(2011, 1, 1), D(2011, 2, 1), 30)]: add(f'=DAYS360({serial(a)},{serial(b)})', w)
isleap = lambda y: y % 4 == 0 and (y % 100 != 0 or y % 400 == 0)
endfeb = lambda d: d.month == 2 and (d + one).month == 3
def yf(a, b, basis):
    if a > b: a, b = b, a
    if a == b: return 0
    if basis in (2, 3): return (b - a).days / (360 if basis == 2 else 365)
    p, q = a.day, b.day
    if basis == 4: p, q = min(p, 30), min(q, 30)
    if basis == 0:
        if p == 31 and q == 31: p = q = 30
        elif p == 31: p = 30
        elif p == 30 and q == 31: q = 30
        elif endfeb(a) and endfeb(b): p = q = 30
        elif endfeb(a): p = 30
    if basis != 1: return ((b.year - a.year) * 360 + (b.month - a.month) * 30 + q - p) / 360
    if a.year == b.year or (a.year + 1 == b.year and (a.month, a.day) >= (b.month, b.day)):
        feb29 = any((a + one * i).month == 2 and (a + one * i).day == 29 for i in range((b - a).days + 1))
        return (b - a).days / (366 if (a.year == b.year and isleap(a.year)) or feb29 else 365)
    return (b - a).days / ((D(b.year + 1, 1, 1) - D(a.year, 1, 1)).days / (b.year - a.year + 1))
edge = [D(2024, 2, 29), D(2023, 2, 28), D(2024, 1, 31), D(2023, 12, 31), D(2024, 3, 31), D(2025, 2, 28), D(2024, 12, 30), D(2028, 2, 29)]
for i in range(70):
    a, b = (random.choice(edge), random.choice(edge)) if i < 35 else (D(random.randint(1990, 2040), random.randint(1, 12), random.randint(1, 28)), D(random.randint(1990, 2040), random.randint(1, 12), random.randint(1, 28)))
    for basis in range(5): add(f'=YEARFRAC({serial(a)},{serial(b)},{basis})', yf(a, b, basis))
    if a <= b:
        p, q = a.day, b.day
        if p == 31 or endfeb(a): p = 30
        if q == 31 and p == 30: q = 30
        add(f'=DAYS360({serial(a)},{serial(b)})', (b.year - a.year) * 360 + (b.month - a.month) * 30 + q - p); add(f'=DAYS360({serial(a)},{serial(b)},TRUE)', (b.year - a.year) * 360 + (b.month - a.month) * 30 + min(b.day, 30) - min(a.day, 30))
add('=YEARFRAC(46000,46100,5)', err('#NUM!'))
# ---- 1.6.5, Part 17 item 2b: HYPERLINK's value is its text to show, or the address when none is given (Microsoft's page
# for HYPERLINK; an empty text shows 0, as LibreOffice gives too); where it leads is the window's (sprofh_t.js) ----
H = {'A1': 'https://example.org/a', 'A2': 'Site', 'A3': 12.5, 'A4': '=1/0', 'A5': True, 'B1': '=HYPERLINK(A1,A3)'}
for f, w in [('=HYPERLINK("https://example.org/")', 'https://example.org/'), ('=HYPERLINK("https://example.org/","Site")', 'Site'), ('=HYPERLINK(A1)', 'https://example.org/a'), ('=HYPERLINK(A1,A2)', 'Site'), ('=HYPERLINK(A1,A3)', 12.5), ('=HYPERLINK(A1,A3)*2', 25), ('=HYPERLINK(A1,A5)', True),
             ('=HYPERLINK("#Sheet1!A1","Up")&"!"', 'Up!'), ('=HYPERLINK(A1,"")', ''), ('=LEN(HYPERLINK(A1))', len(H['A1'])), ('=HYPERLINK(A1,)', 0), ('=HYPERLINK(A1,C9)', 0), ('=HYPERLINK(A4,"x")', err('#DIV/0!')), ('=HYPERLINK(A1,A4)', err('#DIV/0!')), ('=HYPERLINK(A1,NA())', err('#N/A')),
             ('=IF(A3>10,HYPERLINK(A1,"big"),"small")', 'big'), ('=IF(A3>20,HYPERLINK(A1,"big"),"small")', 'small'), ('=B1+1', 13.5), ('=HYPERLINK("https://example.org/?q="&A2&"&n="&A3,A2&" "&A3)', 'Site 12.5')]: add(f, w, H)
os.makedirs(os.path.dirname(os.path.abspath(__file__)), exist_ok=True)
json.dump(cases, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'spreng_ref.json'), 'w'))
print(len(cases), 'cases')
