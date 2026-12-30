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
# ---- 1.6.5, Part 17 item 3: results that fill several cells. An expected result is {"m": [[row], [row]]}. By Microsoft's
# pages for FILTER, SORT, SORTBY, UNIQUE, SEQUENCE, RANDARRAY, TRANSPOSE and "Dynamic array formulas and spilled array
# behavior"; an empty cell shows 0. The order of a sort is that of Excel's page "Sort data in a range or table": numbers,
# texts (capitals do not matter), FALSE, TRUE, errors, empty cells last either way. Worked out with Python's own lists. ----
M = lambda rows: {'m': [list(r) for r in rows]}
NA = err('#N/A')
def show(v): return 0 if v is None else v
def skey(v): return (0, v) if isinstance(v, (int, float)) and not isinstance(v, bool) else (1, v.upper()) if isinstance(v, str) else (2, v) if isinstance(v, bool) else (3, 0)
def pysort(rows, keys):  # keys: [(function of a row's place, 1 or -1)], the first one weighing most; stable
    ix = list(range(len(rows)))
    for f, d in reversed(keys):
        full = sorted((i for i in ix if f(i) is not None), key=lambda i: skey(f(i)), reverse=d < 0)  # reverse keeps equal ones in place too
        ix = full + [i for i in ix if f(i) is None]
    return ix
def table(n, w, pool):
    rows = [[random.choice(pool) for _ in range(w)] for _ in range(n)]
    return rows, {f'{chr(65 + j)}{i + 1}': v for i, r in enumerate(rows) for j, v in enumerate(r) if v is not None}
POOL = [1, 2, 2.5, -3, 10, 7, 'pear', 'Pear', 'apple', 'zoo', 'b', True, False, None, '10']
for t in range(30):
    n, w = random.randint(2, 9), random.randint(1, 3); rows, c = table(n, w, POOL); r = f'A1:{chr(64 + w)}{n}'
    if rows[-1][-1] is None: rows[-1][-1] = 4; c[f'{chr(64 + w)}{n}'] = 4
    k, d = random.randint(1, w), random.choice([1, -1]); o = pysort(rows, [(lambda i: rows[i][k - 1], d)]); srt = M([[show(v) for v in rows[i]] for i in o])
    add(f'=SORT({r},{k},{d})', srt, c)
    if k == 1 and d == 1: add(f'=SORT({r})', srt, c)
    if w > 1:
        d2 = random.choice([1, -1]); o = pysort(rows, [(lambda i: rows[i][1], d), (lambda i: rows[i][0], d2)]); add(f'=SORT({r},{{2,1}},{{{d},{d2}}})', M([[show(v) for v in rows[i]] for i in o]), c)
        o = pysort(list(zip(*rows)), [(lambda j: rows[0][j], d)]); add(f'=SORT({r},1,{d},TRUE)', M([[show(row[j]) for j in o] for row in rows]), c)
    by = [random.randint(0, 4) for _ in range(n)]; b2 = [random.choice(['x', 'Y', 'z']) for _ in range(n)]; c2 = {**c, **{f'H{i + 1}': v for i, v in enumerate(by)}, **{f'I{i + 1}': v for i, v in enumerate(b2)}}
    o = pysort(rows, [(lambda i: by[i], d)]); add(f'=SORTBY({r},H1:H{n},{d})', M([[show(v) for v in rows[i]] for i in o]), c2)
    o = pysort(rows, [(lambda i: by[i], 1), (lambda i: b2[i], -1)]); add(f'=SORTBY({r},H1:H{n},,I1:I{n},-1)', M([[show(v) for v in rows[i]] for i in o]), c2)
    th = random.randint(0, 4); keep = [rows[i] for i in range(n) if by[i] > th]; add(f'=FILTER({r},H1:H{n}>{th},"none")', M([[show(v) for v in x] for x in keep]) if keep else 'none', c2)
    keep = [rows[i] for i in range(n) if by[i] > 1 and b2[i] == 'x']; add(f'=FILTER({r},(H1:H{n}>1)*(I1:I{n}="X"))', M([[show(v) for v in x] for x in keep]) if keep else err('#CALC!'), c2)
    keep = [rows[i] for i in range(n) if by[i]]; add(f'=FILTER({r},H1:H{n})', M([[show(v) for v in x] for x in keep]) if keep else err('#CALC!'), c2)
    same = lambda v: ('s', v.upper()) if isinstance(v, str) else (type(v) is bool, v is None, v)
    seen = {}
    for x in rows: seen.setdefault(tuple(map(same, x)), []).append(x)
    add(f'=UNIQUE({r})', M([[show(v) for v in x[0]] for x in seen.values()]), c); once = [x[0] for x in seen.values() if len(x) == 1]
    add(f'=UNIQUE({r},FALSE,TRUE)', M([[show(v) for v in x] for x in once]) if once else err('#CALC!'), c); add(f'=ROWS(UNIQUE({r}))', len(seen), c)
    add(f'=TRANSPOSE({r})', M([[show(v) for v in x] for x in zip(*rows)]), c)
for t in range(25):
    R, C, s0, d = random.randint(1, 6), random.randint(1, 5), random.randint(-9, 9), random.choice([1, 2, -1, .5]); m = [[s0 + (i * C + j) * d for j in range(C)] for i in range(R)]
    add(f'=SEQUENCE({R},{C},{s0},{d})', M(m)); add(f'=SUM(SEQUENCE({R},{C},{s0},{d})^2)', sum(x * x for r in m for x in r)); add(f'=TRANSPOSE(SEQUENCE({R},{C},{s0},{d}))', M(zip(*m)))
    A = [random.randint(-9, 9) for _ in range(R)]; B = [random.randint(1, 9) for _ in range(C)]; c = {**{f'A{i + 1}': v for i, v in enumerate(A)}, **{f'{chr(66 + j)}9': v for j, v in enumerate(B)}}; b = f'B9:{chr(65 + C)}9'
    add(f'=A1:A{R}*{b}', M([[x * y for y in B] for x in A]), c); add(f'=A1:A{R}&"-"&{b}', M([[f'{x}-{y}' for y in B] for x in A]), c); add(f'=-A1:A{R}%', M([[-x / 100] for x in A]), c)
    add(f'=IF(A1:A{R}>0,A1:A{R},"no")', M([[x if x > 0 else 'no'] for x in A]), c); add(f'=ROUND({b}/3,1)', M([[xround(y / 3, 1) for y in B]]), c); add(f'=MAX(ABS(A1:A{R}))', max(map(abs, A)), c); add(f'=SUM((A1:A{R}>0)*A1:A{R})', sum(x for x in A if x > 0), c)
    if R > 1: add(f'=A1:A{R}+SEQUENCE({R + 1})', M([[A[i] + i + 1] if i < R else [NA] for i in range(R + 1)]), c)  # what one list lacks is #N/A
L = {'A1': 'pear', 'A2': 'apple', 'A3': 'plum', 'A4': 'Pear', 'B1': 4, 'B2': 7, 'B3': 2, 'B4': 9, 'C1': 'x', 'C2': 'y', 'C3': 'z', 'C4': 'w', 'D1': 'plum', 'D2': 'none', 'D3': 'apple', 'F1': '=1/0', 'F2': 3}
for f, w in [('=XLOOKUP(D1:D3,A1:A4,B1:B4)', M([[2], [NA], [7]])), ('=XLOOKUP(D1:D3,A1:A4,B1:B4,"?")', M([[2], ['?'], [7]])), ('=XLOOKUP("plum",A1:A4,B1:C4)', M([[2, 'z']])), ('=XLOOKUP(D1:D3,A1:A4,B1:C4,"?")', M([[2], ['?'], [7]])),
             ('=VLOOKUP("apple",A1:C4,{2,3},FALSE)', M([[7, 'y']])), ('=VLOOKUP(D1:D3,A1:C4,2,FALSE)', M([[2], [NA], [7]])), ('=IFERROR(VLOOKUP(D1:D3,A1:C4,2,FALSE),0)', M([[2], [0], [7]])), ('=IFNA(MATCH(D1:D3,A1:A4,0),"-")', M([[3], ['-'], [2]])),
             ('=COUNTIF(A1:A4,D1:D3)', M([[1], [0], [1]])), ('=SUMIF(A1:A4,A1:A4,B1:B4)', M([[13], [7], [2], [13]])), ('=SUMIFS(B1:B4,A1:A4,D1:D3,C1:C4,"z")', M([[2], [0], [0]])), ('=LARGE(B1:B4,{1;2;3})', M([[9], [7], [4]])), ('=SUM(LARGE(B1:B4,{1,2}))', 16),
             ('=INDEX(A1:C4,0,2)', M([[4], [7], [2], [9]])), ('=INDEX(A1:C4,2,0)', M([['apple', 7, 'y']])), ('=INDEX(A1:C4,{1;3},{1,2})', M([['pear', 4], ['plum', 2]])), ('=INDEX(SORT(A1:B4,2),1,1)', 'plum'), ('=INDEX(SORT(A1:B4,2),0,2)', M([[2], [4], [7], [9]])), ('=SUM(INDEX(A1:C4,0,2))', 22),
             ('=INDEX(SORT(A1:B4,2,-1),SEQUENCE(2),{1,2})', M([['Pear', 9], ['apple', 7]])), ('=IFS(B1:B4>5,"big",B1:B4>3,"mid",TRUE,"small")', M([['mid'], ['big'], ['small'], ['big']])), ('=SWITCH(C1:C2,"x",1,"y",2)', M([[1], [2]])), ('=CHOOSE({2,1},A1:A2,B1:B2)', M([[4, 'pear'], [7, 'apple']])),
             ('=ISERROR(F1:F2)', M([[True], [False]])), ('=IFERROR(F1:F3,"e")', M([['e'], [3], [0]])), ('=F1:F2*2', M([[err('#DIV/0!')], [6]])), ('=SUM(IFERROR(F1:F2,0))', 3), ('=ROW(A2:A4)', M([[2], [3], [4]])), ('=COLUMN(A1:C1)', M([[1, 2, 3]])), ('=SUM(ROW(A1:A4)*B1:B4)', 4 + 14 + 6 + 36), ('=SUM(LEN(A1:A4))', 17),
             ('={1,2;3,4}', M([[1, 2], [3, 4]])), ('={1,2;3,4}*{10;20}', M([[10, 20], [60, 80]])), ('=SUM({1,2;3,4}*{1,0})', 4), ('=MAX(IF(C1:C4="x",B1:B4))', 4), ('=TEXTJOIN(",",TRUE,SORT(UNIQUE(A1:A4)))', 'apple,pear,plum'), ('=TEXTJOIN(",",TRUE,IF(B1:B4>3,A1:A4,""))', 'pear,apple,Pear'), ('=CONCAT(LEFT(A1:A3,1))', 'pap'),
             ('=XOR(B1:B3>3)', False), ('=AND(B1:B4>1)', True), ('=OR(B1:B4>8)', True), ('=AVERAGE(IF(B1:B4>3,B1:B4))', 20 / 3), ('=SUM(1/COUNTIF(A1:A4,A1:A4))', 3), ('=COUNT(FILTER(B1:B4,B1:B4>3))', 3), ('=SUM(FILTER(B1:B4,B1:B4>99,0))', 0), ('=PMT({0.1;0.2}/12,12,1000)', M([[-(1000 * r / 12 * (1 + r / 12) ** 12) / ((1 + r / 12) ** 12 - 1)] for r in (.1, .2)])),
             # one value taken on purpose, and what cannot be: Microsoft's page "Implicit intersection operator: @", and each function's own page
             ('=@A1:A4', err('#VALUE!')), ('=@{5,6}', 5), ('=@SORT(B1:B4)', 2), ('=FILTER(A1:A4,B1:B3>1)', err('#VALUE!')), ('=FILTER(A1:B4,{1,0})', M([['pear'], ['apple'], ['plum'], ['Pear']])), ('=FILTER(A1:B4,A1:A4)', err('#VALUE!')), ('=FILTER(A1:A4,B1:B4>99)', err('#CALC!')), ('=FILTER(A1:B2,F1:F2,"x")', err('#DIV/0!')), ('=FILTER(B1:B4,B1:B4>99,{1,2})', M([[1, 2]])),
             ('=SORT(A1:B4,3)', err('#VALUE!')), ('=SORT(A1:B4,1,2)', err('#VALUE!')), ('=SORT(A1:B4,0)', err('#VALUE!')), ('=SORTBY(A1:A4,B1:B3)', err('#VALUE!')), ('=SORTBY(A1:A4,B1:B4,0)', err('#VALUE!')), ('=SORTBY(A1:C1,A2:C2,-1)', M([['x', 'pear', 4]])), ('=UNIQUE({1,1,2},TRUE)', M([[1, 2]])), ('=UNIQUE({1,1,2},TRUE,TRUE)', 2), ('=UNIQUE({1;1},FALSE,TRUE)', err('#CALC!')),
             ('=SEQUENCE(3)', M([[1], [2], [3]])), ('=SEQUENCE(,3)', M([[1, 2, 3]])), ('=SEQUENCE(0)', err('#CALC!')), ('=SEQUENCE(-1)', err('#VALUE!')), ('=SEQUENCE(2.9)', M([[1], [2]])), ('=SEQUENCE(2,2,,5)', M([[1, 6], [11, 16]])), ('=RANDARRAY(2,1,5,5)', M([[5], [5]])), ('=RANDARRAY(1,3,7,7,TRUE)', M([[7, 7, 7]])), ('=RANDARRAY(1,1,2,1)', err('#VALUE!')), ('=RANDARRAY(1,1,1.5,2,TRUE)', err('#VALUE!')), ('=AND(RANDARRAY(20,5)>=0,RANDARRAY(20,5)<1)', True), ('=SUM(--(RANDARRAY(30,1,1,6,TRUE)>6))', 0),
             ('=ERROR.TYPE(SEQUENCE(0))', 14), ('=A1#', err('#REF!')), ('=AGGREGATE(14,6,B1:B4/(B1:B4>3),{1;2})', M([[9], [7]])), ('=SUMPRODUCT(SORT(B1:B4)*{1;0;0;1})', 11), ('=N9:N11', M([[0], [0], [0]])), ('=ISFORMULA(F1:F2)', M([[True], [False]])), ('=TRUE()', True), ('=IF(FALSE(),1,2)', 2)]: add(f, w, L)
# ---- item 4: LET, LAMBDA and the functions that take one. The rules: Microsoft's pages on each (LAMBDA: #CALC! when it is
# not called, #VALUE! for the wrong number of values, #NUM! for too many calls; REDUCE: without a start, the first value is
# it; BYROW: #CALC! for more than one value; MAKEARRAY: #VALUE! below 1), exceljet.net's on SCAN. Results by Python ----
from functools import reduce as fold
from itertools import accumulate
random.seed(17004)
VAL, CALC, NUM_, DIV = err('#VALUE!'), err('#CALC!'), err('#NUM!'), err('#DIV/0!')
for t in range(40):
    R, C = random.randint(1, 6), random.randint(1, 4); m = [[random.randint(-9, 9) for _ in range(C)] for _ in range(R)]; c = {f'{chr(65 + j)}{i + 1}': m[i][j] for i in range(R) for j in range(C)}
    r = f'A1:{chr(64 + C)}{R}'; al = [x for w in m for x in w]; k = random.randint(1, 5); st = random.randint(-3, 3)
    add(f'=LET(x,{r},k,{k},x*k+1)', M([[x * k + 1 for x in w] for w in m]), c); add(f'=LET(x,{r},s,SUM(x),n,COUNT(x),IF(n>3,s/n,s))', sum(al) / len(al) if len(al) > 3 else sum(al), c)
    add(f'=MAP({r},LAMBDA(x,IF(x>{k},x*x,-x)))', M([[x * x if x > k else -x for x in w] for w in m]), c); add(f'=MAP({r},{r},LAMBDA(a,b,a*b+{k}))', M([[x * x + k for x in w] for w in m]), c)
    add(f'=REDUCE({st},{r},LAMBDA(a,x,a*2+x))', fold(lambda a, x: a * 2 + x, al, st), c); add(f'=REDUCE(,{r},LAMBDA(a,x,a-x))', fold(lambda a, x: a - x, al), c)
    acc = list(accumulate(al, initial=st))[1:]; add(f'=SCAN({st},{r},LAMBDA(a,x,a+x))', M([acc[i * C:i * C + C] for i in range(R)]), c); acc = list(accumulate(al, max)); add(f'=SCAN(,{r},LAMBDA(a,x,MAX(a,x)))', M([acc[i * C:i * C + C] for i in range(R)]), c)
    add(f'=BYROW({r},LAMBDA(w,MAX(w)-MIN(w)))', M([[max(w) - min(w)] for w in m]), c); add(f'=BYROW({r}*2,SUM)', M([[2 * sum(w)] for w in m]), c); add(f'=BYCOL({r},LAMBDA(w,SUMSQ(w)))', M([[sum(w[j] ** 2 for w in m) for j in range(C)]]), c); add(f'=BYCOL({r},COUNT)', M([[R] * C]), c)
    add(f'=MAKEARRAY({R},{C},LAMBDA(r,c,r*{k}-c))', M([[(i + 1) * k - j - 1 for j in range(C)] for i in range(R)])); add(f'=SUM(MAP({r},LAMBDA(x,LET(y,x-{k},y^2))))', sum((x - k) ** 2 for x in al), c)
    f_ = lambda x: x * k - 1; add(f'=LET(f,LAMBDA(x,x*{k}-1),f(f(A1)))', f_(f_(m[0][0])), c)
L = {'A1': 'Fred', 'A2': 'Amy', 'A3': 'Fred', 'B1': 3, 'B2': 8, 'B3': 5, 'C1': 'w', 'C2': '', 'D1': '=1/0', 'E1': True, 'E2': False}
for f, w in [('=LET(x,5,SUM(x,1))', 6), ('=LET(X,5,x+1)', 6), ('=LET(x,2,y,x*3,z,y+x,z*y)', 48), ('=LET(x,1,LET(x,2,x)+x)', 3), ('=LET(x,1/0,IFERROR(x,7))', 7), ('=LET(x,1/0,5)', 5), ('=LET(x,1/0,x+1)', DIV), ('=LET(x,A1:A3,ROWS(x))', 3), ('=LET(x,A1:A3,COUNTIF(x,"fred"))', 2),
             ('=LET(who,"Fred",list,FILTER(A1:B3,A1:A3=who),SUM(INDEX(list,0,2)))', 8), ('=LET(sum,SUM(B1:B3),n,COUNT(B1:B3),SUM(sum,n))', 19), ('=LET(a,"x,y(",a&"a")', 'x,y(a'), ('=LET(größe,3,größe*2)', 6), ('=LET(x_1,4,x_1^2)', 16), ('=LET(x,B1:B3,@x)', VAL), ('=LET(x,9,y)', err('#NAME?')), ('=LET(t,LAMBDA(x,x+1),t(2)*3)', 9),
             ('=LET(f,LAMBDA(n,f(n)),f(1))', err('#NAME?')), ('=LAMBDA(number,number+1)(1)', 2), ('=LAMBDA(a,b,SQRT((a^2+b^2)))(3,4)', 5), ('=LAMBDA(temp,(5/9)*(temp-32))(104)', 40), ('=LAMBDA(5)()', 5), ('=LAMBDA(x,x+1)', CALC), ('=LAMBDA(x,x)*2', CALC), ('=LAMBDA(x,y,x+y)(1)', VAL), ('=LAMBDA(x,x)(1,2)', VAL),
             ('=LAMBDA(text,LEN(TRIM(text))-LEN(SUBSTITUTE(TRIM(text)," ",""))+1)("I came, I saw, I conquered.")', 6), ('=LAMBDA(year,TEXT(DATE(year,11,CHOOSE(WEEKDAY(DATE(year,11,1)),26,25,24,23,22,28,27)),"mm/dd/yyyy"))(2024)', '11/28/2024'),
             ('=LAMBDA(x,LAMBDA(y,x-y))(9)(2)', 7), ('=LET(add,LAMBDA(n,LAMBDA(x,x+n)),plus,add(10),plus(1)+add(1)(1))', 13), ('=LET(n,1,f,LAMBDA(x,x+n),LET(n,100,f(1)))', 2), ('=LAMBDA(x,[y],IF(ISOMITTED(y),"none",y))(1)', 'none'), ('=LAMBDA(x,[y],IF(ISOMITTED(y),"none",y))(1,2)', 2), ('=LAMBDA(x,[y],x+y)(4)', 4), ('=TYPE(LAMBDA(x,x))', 128),
             ('=LAMBDA(x,x*2)(B1:B3)', M([[6], [16], [10]])), ('=LAMBDA(x,SUM(x))(B1:B3)', 16), ('=LET(f,5,f(1))', VAL), ('=LAMBDA(x,x)(1/0)', DIV), ('=LAMBDA(x,IFERROR(x,"e"))(1/0)', 'e'), ('=LET(go,LAMBDA(me,n,IF(n<2,1,n*me(me,n-1))),go(go,10))', 3628800), ('=LET(go,LAMBDA(me,n,me(me,n+1)),go(go,1))', NUM_),
             ('=MAP(A1:A3,LAMBDA(a,UPPER(LEFT(a,1))))', M([['F'], ['A'], ['F']])), ('=MAP(E1:E2,LAMBDA(a,AND(a,TRUE)))', M([[True], [False]])), ('=FILTER(B1:B3,MAP(A1:A3,B1:B3,LAMBDA(s,c,AND(s="Fred",c>3))))', 5), ('=MAP(A1:A3,LAMBDA(a,b,a))', VAL), ('=MAP(A1:A3,5)', VAL), ('=MAP({1,2,3},5,LAMBDA(a,b,a+b))', M([[6, NA, NA]])), ('=MAP(B1:B2,LAMBDA(x,{1,2}))', M([[CALC], [CALC]])), ('=MAP(D1:E1,LAMBDA(x,IFERROR(x,0)))', M([[0, True]])), ('=MAP(D1:D2,LAMBDA(x,x))', M([[DIV], [0]])), ('=MAP(B1:B3,LAMBDA(x,LAMBDA(y,y)))', M([[CALC]] * 3)), ('=MAP(B1:B3,LAMBDA(x,ROW(x)))', M([[1], [2], [3]])),
             ('=REDUCE(0,B1:B3,LAMBDA(a,n,IF(ISEVEN(n),1+a,a)))', 1), ('=REDUCE("",A1:A3,LAMBDA(a,n,a&LEFT(n,1)))', 'FAF'), ('=REDUCE(0,D1:D2,LAMBDA(a,n,a+n))', DIV), ('=REDUCE(0,D1:E1,LAMBDA(a,n,a+IFERROR(n,5)))', 6), ('=REDUCE({1;2},B1:B3,LAMBDA(a,n,a+n))', M([[17], [18]])), ('=REDUCE(0,B1:B3,LAMBDA(a,a))', VAL), ('=REDUCE(0,B1:B3,SUM)', 16),
             ('=SCAN(0,{1,2,3},LAMBDA(a,v,a+v))', M([[1, 3, 6]])), ('=SCAN("",{"a","b","c"},LAMBDA(a,v,a&v))', M([['a', 'ab', 'abc']])), ('=SCAN(0,B1:B3,COUNT)', M([[2], [2], [2]])), ('=MAX(SCAN(0,{"l";"w";"w";"l";"w";"w";"w"},LAMBDA(a,v,IF(v="w",a+1,0))))', 3), ('=SCAN(1,{1,2;3,4},LAMBDA(a,b,a*b))', M([[1, 2], [6, 24]])),
             ('=BYROW(A1:B3,LAMBDA(r,INDEX(r,1)&INDEX(r,2)))', M([['Fred3'], ['Amy8'], ['Fred5']])), ('=BYROW(A1:B3,LAMBDA(r,r))', M([[CALC]] * 3)), ('=BYROW(A1:B3)', CALC), ('=BYROW(A1:B3,LAMBDA(a,b,1))', VAL), ('=BYROW(D1:E2,LAMBDA(r,COUNT(r)))', M([[0], [0]])), ('=BYCOL(A1:B3,LAMBDA(c,COLUMN(c)))', M([[1, 2]])), ('=BYCOL({1,2;3,4},LAMBDA(c,SUM(c)))', M([[4, 6]])),
             ('=MAKEARRAY(3,3,LAMBDA(r,c,r*c))', M([[1, 2, 3], [2, 4, 6], [3, 6, 9]])), ('=MAKEARRAY(0,3,LAMBDA(r,c,r*c))', VAL), ('=MAKEARRAY(2,"x",LAMBDA(r,c,r*c))', VAL), ('=MAKEARRAY(2.9,1,LAMBDA(r,c,r))', M([[1], [2]])), ('=MAKEARRAY(2,2,LAMBDA(r,r))', VAL),
             ('=LET(a,REPT("x",32767),LEN(a&"y"))', 32768), ('=LET(a,REPT("x",32767)&"y",LEN(a))', VAL), ('=SUMPRODUCT(MAP(B1:B3,LAMBDA(x,x*2)),B1:B3)', 196), ('=SORT(MAP(B1:B3,LAMBDA(x,-x)))', M([[-8], [-5], [-3]])), ('=SUM(LET(x,B1:B3,x*2))', 32)]: add(f, w, L)
# ---- item 5: lists taken apart and put together. The rules and the examples named "MS": Microsoft's page for each function;
# exceljet.net's on TAKE (more than there is: all of it; TAKE and DROP give a range, so COUNTIF works on it) and TOCOL (nothing left: #CALC!).
# DROP(list, 0) is the whole list: Microsoft's page has TAKE's sentence about #CALC! there, exceljet's says all of it, and
# DROP(list,0,1) is how a column is dropped. Results by Python's own lists and re, not by the engine's way of doing it ----
import re as re_
random.seed(17005)
letter = lambda j: chr(65 + j)
def xtext(v): return '' if v is None else str(v).upper() if isinstance(v, bool) else str(v)
def shown(rows): rows = [list(r) for r in rows]; return M(rows if rows == [[None]] else [[show(v) for v in r] for r in rows])  # one empty cell alone stays empty here, as =Z9 does
def textcut(t, ds, ci=False): return re_.split('|'.join(re_.escape(d) for d in sorted(ds, key=len, reverse=True)), t, flags=re_.I if ci else 0)
q_ = lambda t: '"' + t + '"'
lst = lambda ds: q_(ds[0]) if len(ds) == 1 else '{' + ','.join(map(q_, ds)) + '}'
for t in range(60):
    n, w = random.randint(1, 6), random.randint(1, 5); rows, c = table(n, w, POOL); r = f'A1:{letter(w - 1)}{n}';
    if rows[-1][-1] is None: rows[-1][-1] = 4; c[f'{letter(w - 1)}{n}'] = 4
    k, j = random.choice([-7, -2, -1, 1, 2, 3]), random.choice([-6, -2, -1, 1, 2]); tk = lambda l, k: l[:k] if k > 0 else l[k:]; dr = lambda l, k: l[k:] if k >= 0 else l[:k]
    add(f'=TAKE({r},{k})', shown(tk(rows, k)), c); add(f'=TAKE({r},,{j})', shown([tk(x, j) for x in rows]), c); add(f'=TAKE({r}&"",{k},{j})', M([[xtext(v) for v in tk(x, j)] for x in tk(rows, k)]), c)
    m = dr(rows, k); add(f'=DROP({r},{k})', shown(m) if m else err('#CALC!'), c); m = [dr(x, j) for x in rows]; add(f'=DROP({r},0,{j})', shown(m) if m[0] else err('#CALC!'), c)
    add(f'=COUNTIF(TAKE({r},{k}),"pear")', sum(isinstance(v, str) and v.lower() == 'pear' for x in tk(rows, k) for v in x), c)
    p = [random.choice([1, -1]) * random.randint(1, w) for _ in range(random.randint(1, 4))]; ix = [a - 1 if a > 0 else w + a for a in p]; add(f'=CHOOSECOLS({r},{",".join(map(str, p))})', shown([[x[i] for i in ix] for x in rows]), c)
    p = [random.choice([1, -1]) * random.randint(1, n) for _ in range(random.randint(1, 4))]; ix = [a - 1 if a > 0 else n + a for a in p]; add(f'=CHOOSEROWS({r},{{{",".join(map(str, p))}}})', shown([rows[i] for i in ix]), c)
    ro = [v for x in rows for v in x]; co = [v for x in zip(*rows) for v in x]; full = lambda l: [v for v in l if v is not None]
    add(f'=TOCOL({r})', shown([[v] for v in ro]), c); add(f'=TOROW({r},,TRUE)', shown([co]), c); add(f'=TOCOL({r},1,TRUE)', shown([[v] for v in full(co)]), c); add(f'=TOROW({r},3)', shown([full(ro)]), c)
    k = random.randint(1, 7); fill = random.choice([None, '"x"', '0']); f = NA if fill is None else 'x' if fill == '"x"' else 0; tail = '' if fill is None else ',' + fill; bl = lambda l: [l[i:i + k] + [f] * (min(k, len(l)) - len(l[i:i + k])) for i in range(0, len(l), k)]
    add(f'=WRAPROWS(TOCOL({r}),{k}{tail})', shown(bl(ro)), c); add(f'=WRAPCOLS(TOROW({r}),{k}{tail})', shown(zip(*bl(ro))), c)
    if n == 1 or w == 1: add(f'=WRAPROWS({r},{k}{tail})', shown(bl(ro)), c)
    else: add(f'=WRAPROWS({r},{k}{tail})', err('#VALUE!'), c)
    a, b = random.randint(-1, 3), random.randint(-1, 2); add(f'=EXPAND({r},{n + a},{w + b}{tail})', err('#VALUE!') if a < 0 or b < 0 else shown([x + [f] * b for x in rows] + [[f] * (w + b)] * a), c); add(f'=EXPAND({r},,{w + 1}{tail})', shown([x + [f] for x in rows]), c)
    n2, w2 = random.randint(1, 4), random.randint(1, 5); r2, c2 = table(n2, w2, POOL); r2[-1][-1] = 'end'; c = {**c, **{f'{letter(9 + j)}{i + 1}': v for i, x in enumerate(r2) for j, v in enumerate(x) if v is not None}}; s2 = f'J1:{letter(8 + w2)}{n2}'
    W, H = max(w, w2), max(n, n2); add(f'=VSTACK({r},{s2})', shown([x + [NA] * (W - len(x)) for x in rows + r2]), c); add(f'=HSTACK({r},{s2})', shown([(rows[i] if i < n else [NA] * w) + (r2[i] if i < n2 else [NA] * w2) for i in range(H)]), c)
    add(f'=ROWS(VSTACK({r},"-",{s2}))&"x"&COLUMNS(HSTACK({r},"-",{s2}))', f'{n + n2 + 1}x{w + w2 + 1}', c)
WORDS = ['red', 'Red', 'a', 'B', '', 'x y', '12', 'é', 'end']
for t in range(120):
    ds = random.choice([['-'], [', '], ['-', ';'], ['and'], ['--', '-'], [',', ', ']]); ws = [random.choice(WORDS) for _ in range(random.randint(1, 6))]; T = ws[0]
    for x in ws[1:]: d = random.choice(ds); T += (d.upper() if random.random() < .3 else d) + x
    c = {'A1': T}; ci = random.choice([False, True]); got = textcut(T, ds, ci); marks = [(m.start(), m.end()) for m in re_.finditer('|'.join(re_.escape(d) for d in sorted(ds, key=len, reverse=True)), T, re_.I if ci else 0)]
    add(f'=TEXTSPLIT(A1,{lst(ds)}{",,,1" if ci else ""})', M([got]) if len(got) > 1 else got[0], c); keep = [x for x in got if x]
    add(f'=TEXTSPLIT(A1,,{lst(ds)},TRUE,{int(ci)})', err('#CALC!') if not keep else M([[x] for x in keep]) if len(keep) > 1 else keep[0], c)
    # ambiguous from the right only where marks touch or overlap: those are left to the fixed cases below
    for n in [random.randint(1, 4), -random.randint(1, 4)]:
        if n < 0 and any(b[0] <= a[1] for a, b in zip(marks, marks[1:])) or not T: continue
        g = marks[n - 1] if 0 < n <= len(marks) else marks[n] if n < 0 and -n <= len(marks) else None; big_ = abs(n) > len(T); e = err('#VALUE!')
        m = f'{n},{int(ci)}'; add(f'=TEXTBEFORE(A1,{lst(ds)},{m})', e if big_ else T[:g[0]] if g else NA, c); add(f'=TEXTAFTER(A1,{lst(ds)},{m},,"none")', e if big_ else T[g[1]:] if g else 'none', c)
        z = g or ((len(T),) * 2 if n == len(marks) + 1 else (0, 0) if -n == len(marks) + 1 else None); add(f'=TEXTBEFORE(A1,{lst(ds)},{m},1)', e if big_ else T[:z[0]] if z else NA, c); add(f'=TEXTAFTER(A1,{lst(ds)},{m},1)', e if big_ else T[z[1]:] if z else NA, c)
for t in range(30):
    g = [[random.choice(['a', 'b7', '3', 'zz', '']) for _ in range(random.randint(1, 4))] for _ in range(random.randint(1, 4))]; T = ';'.join(','.join(x) for x in g); c = {'A1': T}; W = max(map(len, g)); out = lambda g, f: M([x + [f] * (max(map(len, g)) - len(x)) for x in g])
    if len(g) * W > 1: add('=TEXTSPLIT(A1,",",";")', out(g, NA), c); add('=TEXTSPLIT(A1,",",";",,,"-")', out(g, '-'), c); add('=TEXTJOIN(";",FALSE,TEXTSPLIT(A1,,";"))', T, c)
    g = [y for y in ([v for v in x if v] for x in g) if y]
    if sum(map(len, g)) > 1: add('=TEXTSPLIT(A1,",",";",TRUE,,"")', out(g, ''), c)
RED = {'A2': "Little Red Riding Hood's red hood", 'A3': "Little red Riding Hood's red hood", 'B2': 'Marcus Aurelius', 'B3': 'Socrates', 'B4': 'Immanuel Kant', 'C2': 'Do. Or do not. There is no try. -Anonymous', 'D1': '=1/0', 'E1': '-', 'E2': ';'}
YODA = RED['C2']
for f, w in [(f'=TEXT{a}({b})', w) for a, b, w in [('BEFORE', 'A2,"Red"', 'Little '), ('BEFORE', 'A3,"Red"', NA), ('BEFORE', 'A3,"red",2', "Little red Riding Hood's "), ('BEFORE', 'A3,"red",-2', 'Little '), ('BEFORE', 'A3,"Red",,FALSE', NA), ('BEFORE', 'A3,"red",3', NA),  # MS
             ('BEFORE', 'B2," ",,,1', 'Marcus'), ('BEFORE', 'B3," ",,,0', NA), ('BEFORE', 'B3," ",,,1', 'Socrates'), ('BEFORE', 'B4," ",,,1', 'Immanuel'), ('BEFORE', 'A3,"red hood"', "Little red Riding Hood's "), ('BEFORE', 'A3,""', ''), ('BEFORE', 'A3,"",-1', RED['A3']),
             ('AFTER', 'A2,"Red"', " Riding Hood's red hood"), ('AFTER', 'A2,"basket"', NA), ('AFTER', 'A3,"red",2', ' hood'), ('AFTER', 'A3,"red",-2', " Riding Hood's red hood"), ('AFTER', 'A3,"Red",,FALSE', NA), ('AFTER', 'A2,"red",3', NA), ('AFTER', 'B2," ",,,1', 'Aurelius'), ('AFTER', 'B3," ",,,0', NA), ('AFTER', 'B3," ",,,1', ''), ('AFTER', 'B4," ",,,1', 'Kant'), ('AFTER', 'A3,""', RED['A3']), ('AFTER', 'A3,"",-1', ''),
             ('BEFORE', '"abc","b",0', err('#VALUE!')), ('BEFORE', '"abc","b",4', err('#VALUE!')), ('BEFORE', '"","b"', ''), ('BEFORE', 'D1,"b"', DIV), ('AFTER', '"abc","b",1,2', err('#VALUE!')), ('AFTER', '"abc","b",1,0,2', err('#VALUE!')), ('BEFORE', '"a*b","*"', 'a'), ('BEFORE', '"ab?","?"', 'ab'), ('AFTER', '12.5,"."', '5'), ('BEFORE', '"abc","z",,,,0', 0), ('BEFORE', '"abc","z",,,,NA()', NA), ('BEFORE', '"abc","b",,,,1/0', 'a'),
             ('BEFORE', '"ABX-112-Red-Y","-",-1', 'ABX-112-Red'), ('BEFORE', '"ABX-112-Red-Y","-",-2', 'ABX-112'), ('BEFORE', '"ABX-123-Red-XYZ","-",4,,1', 'ABX-123-Red-XYZ'), ('BEFORE', '"aaa","aa",-1', 'a'), ('AFTER', '"a, b",{",",", "},-1', 'b'), ('AFTER', '"a, b",{",",", "}', 'b'), ('BEFORE', '"a-b;c",E1:E2,2', 'a-b')]] + [
             ('=TEXTBEFORE(B2:B4," ",,,,"?")', M([['Marcus'], ['?'], ['Immanuel']])), ('=TEXTAFTER(B2:B4," ")', M([['Aurelius'], [NA], ['Kant']])), ('=TEXTBEFORE("a-b-c","-",{1,2})', M([['a', 'a-b']])),
             ('=TEXTSPLIT(C2,".")', M([['Do', ' Or do not', ' There is no try', ' -Anonymous']])), ('=TEXTSPLIT(C2,{".","-"})', M([['Do', ' Or do not', ' There is no try', ' ', 'Anonymous']])), ('=TEXTSPLIT(C2,,{".","-"},TRUE)', M([['Do'], [' Or do not'], [' There is no try'], [' '], ['Anonymous']])), ('=TEXTSPLIT(C2," ",".",TRUE)', M([['Do', NA, NA, NA], ['Or', 'do', 'not', NA], ['There', 'is', 'no', 'try'], ['-Anonymous', NA, NA, NA]])), ('=TEXTSPLIT("1,2,3;4,5,6",",",";")', M([['1', '2', '3'], ['4', '5', '6']])),  # MS
             ('=SUM(--TEXTSPLIT("1,2,3;4,5,6",",",";"))', 21), ('=TEXTSPLIT(B2:B4," ")', M([['Marcus'], ['Socrates'], ['Immanuel']])), ('=TEXTSPLIT("abc","")', err('#VALUE!')), ('=TEXTSPLIT("abc",)', err('#VALUE!')), ('=TEXTSPLIT(D1," ")', DIV), ('=TEXTSPLIT("a1b2c",{1,2})', M([['a', 'b', 'c']])), ('=TEXTSPLIT("a-b;c",E1:E2)', M([['a', 'b', 'c']])), ('=TEXTSPLIT("a,b;c",",",";",,,1/0)', M([['a', 'b'], ['c', DIV]]))]: add(f, w, RED)
L = {'A1': 1, 'B1': 2, 'C1': 3, 'A2': 4, 'B2': 5, 'C2': 6, 'A3': 7, 'B3': 8, 'C3': 9, 'E1': 'A', 'F1': 'B', 'G1': 'C', 'H1': 'D', 'I1': 'E', 'J1': 'F', 'K1': 'G', 'M1': '=1/0', 'M3': 5}; CALC_, VALU, NUMB = err('#CALC!'), err('#VALUE!'), err('#NUM!')
for f, w in [('=TAKE(A1:C3,2)', M([[1, 2, 3], [4, 5, 6]])), ('=TAKE(A1:C3,,2)', M([[1, 2], [4, 5], [7, 8]])), ('=TAKE(A1:C3,-2)', M([[4, 5, 6], [7, 8, 9]])), ('=TAKE(A1:C3,2,2)', M([[1, 2], [4, 5]])), ('=TAKE(A1:C3,0)', CALC_), ('=TAKE(A1:C3,1,0)', CALC_), ('=TAKE(A1:C3,0.5)', CALC_), ('=TAKE(A1:C3,"x")', VALU), ('=TAKE(A1:C3,99,-99)', M([[1, 2, 3], [4, 5, 6], [7, 8, 9]])),  # MS
             ('=DROP(A1:C3,2)', M([[7, 8, 9]])), ('=DROP(A1:C3,,2)', M([[3], [6], [9]])), ('=DROP(A1:C3,-2)', M([[1, 2, 3]])), ('=DROP(A1:C3,2,2)', 9), ('=DROP(A1:C3,3)', CALC_), ('=DROP(A1:C3,,-4)', CALC_), ('=DROP(A1:C3,0)', M([[1, 2, 3], [4, 5, 6], [7, 8, 9]])), ('=ROW(DROP(A1:C3,2))', 3), ('=SUBTOTAL(9,TAKE(A1:C3,-1))', 24), ('=TAKE(A1:C3,1,1)+1', 2), ('=SUM(DROP(A:C,1))', 39), ('=TAKE(SORT(A1:C3,2,-1),1)', M([[7, 8, 9]])), ('=ROWS(TAKE(A:A,-5))', 5),
             ('=CHOOSEROWS(A1:C3,1,3,1)', M([[1, 2, 3], [7, 8, 9], [1, 2, 3]])), ('=CHOOSECOLS(A1:C3,-1,-2)', M([[3, 2], [6, 5], [9, 8]])), ('=CHOOSECOLS(A1:C3,0)', VALU), ('=CHOOSECOLS(A1:C3,4)', VALU), ('=CHOOSEROWS(A1:C3,-4)', VALU), ('=CHOOSECOLS(A1:C3)', VALU), ('=CHOOSECOLS(A1:C3,{1,3},2)', M([[1, 3, 2], [4, 6, 5], [7, 9, 8]])), ('=SUM(CHOOSECOLS(A:C,1,3))', 30), ('=CHOOSECOLS(A1:C3,1.9)', M([[1], [4], [7]])),
             ('=VSTACK(A1:B3,A1:C2,M1)', M([[1, 2, NA], [4, 5, NA], [7, 8, NA], [1, 2, 3], [4, 5, 6], [DIV, NA, NA]])), ('=IFERROR(VSTACK(A1:B1,"x"),"")', M([[1, 2], ['x', '']])), ('=HSTACK(A1:B3,B1:C2,A1:B1)', M([[1, 2, 2, 3, 1, 2], [4, 5, 5, 6, NA, NA], [7, 8, NA, NA, NA, NA]])), ('=VSTACK(1,2)', M([[1], [2]])), ('=HSTACK("a",1/0)', M([['a', DIV]])), ('=SUM(VSTACK(A1:C1,A3:C3))', 30), ('=SORT(VSTACK(A3:A3,A1:A2))', M([[1], [4], [7]])), ('=SUM(VSTACK(A:A,C:C))', 30), ('=INDEX(VSTACK(A:A,C:C),100001)', 3), ('=VSTACK(5)', 5),
             ('=TOCOL(M1:M3)', M([[DIV], [0], [5]])), ('=TOCOL(M1:M3,1)', M([[DIV], [5]])), ('=TOCOL(M1:M3,2)', M([[0], [5]])), ('=TOCOL(M1:M3,3)', 5), ('=TOCOL(M2:M2,1)', CALC_), ('=TOCOL(A1:C1,4)', VALU), ('=TOCOL(A1:C1,-1)', VALU), ('=TOCOL(A:A,1)', M([[1], [4], [7]])), ('=TOROW(A1:B2,,1)', M([[1, 4, 2, 5]])),
             ('=WRAPCOLS(E1:K1,3)', M([['A', 'D', 'G'], ['B', 'E', NA], ['C', 'F', NA]])), ('=WRAPCOLS(E1:K1,3,"x")', M([['A', 'D', 'G'], ['B', 'E', 'x'], ['C', 'F', 'x']])), ('=WRAPROWS(E1:K1,3)', M([['A', 'B', 'C'], ['D', 'E', 'F'], ['G', NA, NA]])), ('=WRAPROWS(E1:G1,9)', M([['A', 'B', 'C']])), ('=WRAPCOLS(E1:G1,9)', M([['A'], ['B'], ['C']])), ('=WRAPROWS(E1:G1,0)', NUMB), ('=WRAPROWS(A1:C3,2)', VALU), ('=WRAPROWS(5,2)', 5), ('=WRAPROWS(E1:G1,2,D9)', M([['A', 'B'], ['C', 0]])),
             ('=EXPAND(A1:B2,3,3)', M([[1, 2, NA], [4, 5, NA], [NA, NA, NA]])), ('=EXPAND(A1,3,3,"-")', M([[1, '-', '-'], ['-', '-', '-'], ['-', '-', '-']])), ('=EXPAND(A1:B2,1)', VALU), ('=EXPAND(A1:B2,,1)', VALU), ('=EXPAND(A1:B2,3)', M([[1, 2], [4, 5], [NA, NA]])), ('=EXPAND(A1:B2,2,2)', M([[1, 2], [4, 5]])),
             ('=LET(t,VSTACK(A1:C1,A2:C2),SUM(TAKE(t,-1)))', 15), ('=BYROW(A1:C3,LAMBDA(r,SUM(DROP(r,,1))))', M([[5], [11], [17]])), ('=REDUCE("n",A1:A3,LAMBDA(a,x,VSTACK(a,x*2)))', M([['n'], [2], [8], [14]])), ('=TEXTJOIN("|",TRUE,TOCOL(A1:C2,,TRUE))', '1|4|2|5|3|6')]: add(f, w, L)
# ---- item 6: trends, statistics, distributions and tests. The rules: Microsoft's pages for LINEST, SLOPE, TREND, GROWTH, FREQUENCY, MODE.MULT, SKEW.P, STANDARDIZE,
# PERCENTRANK.INC, CHISQ.TEST, T.TEST, Z.TEST and F.TEST, whose examples ("MS") are here; which of several most common values MODE gives: a real case on
# learn.microsoft.com (questions/4809904). Straight lines and moments are worked out in exact fractions, by the normal equations (the engine does it by
# columns at right angles); the distributions are scipy's. Very small chances are compared by their logarithm ----
from fractions import Fraction as Fr
import scipy.stats as ss
random.seed(17006)
col = lambda j, l: {f'{letter(j)}{i + 1}': v for i, v in enumerate(l) if v is not None}
sq = lambda f: math.sqrt(f)
fr = lambda l: [Fr(x) for x in l]
mom = lambda l: (sum(fr(l)) / len(l), lambda k: sum((x - sum(fr(l)) / len(l)) ** k for x in fr(l)))
def solve(A, B):  # exact; A square, B the same number of rows
    n = len(A); M_ = [list(a) + list(b) for a, b in zip(A, B)]
    for i in range(n):
        p = next(r for r in range(i, n) if M_[r][i]); M_[i], M_[p] = M_[p], M_[i]; M_[i] = [x / M_[i][i] for x in M_[i]]
        for r in range(n):
            if r != i and M_[r][i]: M_[r] = [x - M_[r][i] * y for x, y in zip(M_[r], M_[i])]
    return [r[n:] for r in M_]
def ols(y, xs, const=True):
    n = len(y); X = [[Fr(x[i]) for x in xs] + ([Fr(1)] if const else []) for i in range(n)]; k = len(X[0]); y = fr(y)
    A = [[sum(r[i] * r[j] for r in X) for j in range(k)] for i in range(k)]; inv = solve(A, [[Fr(i == j) for j in range(k)] for i in range(k)]); b = [sum(inv[i][j] * sum(r[j] * v for r, v in zip(X, y)) for j in range(k)) for i in range(k)]
    rss = sum((v - sum(p * q for p, q in zip(r, b))) ** 2 for r, v in zip(X, y)); m = sum(y) / n if const else 0; tot = sum((v - m) ** 2 for v in y); df = n - k; s2 = rss / df if df else Fr(0)
    return dict(b=b, se=[sq(s2 * inv[i][i]) for i in range(k)], rss=rss, reg=tot - rss, df=df, s=sq(s2), r2=1 - rss / tot if tot else 1, F=(tot - rss) / len(xs) / s2 if s2 else None)
def linest(o, xs, const, e=lambda x: float(x)):
    k = len(xs); b, s = o['b'], o['se']; pad = [NA] * (k - 1)
    return [[e(x) for x in b[:k][::-1]] + [e(b[k] if const else 0)], s[:k][::-1] + [s[k] if const else NA], [float(o['r2']), o['s']] + pad, [float(o['F']), o['df']] + pad, [float(o['reg']), float(o['rss'])] + pad]
num1 = lambda: random.choice([random.randint(-20, 99), round(random.uniform(-50, 50), 2)])
for t in range(45):
    n = random.randint(4, 14); x, y = [num1() for _ in range(n)], [num1() for _ in range(n)]
    if len(set(x)) < 2: continue
    c = {**col(0, y), **col(1, x)}; Y, X = f'A1:A{n}', f'B1:B{n}'; o = ols(y, [x]); m, b = o['b']; r = float((sum(a_ * b_ for a_, b_ in zip(fr(x), fr(y))) - n * mom(x)[0] * mom(y)[0])) / math.sqrt(mom(x)[1](2) * mom(y)[1](2)); cov = r * math.sqrt(mom(x)[1](2) * mom(y)[1](2)); q = num1()
    for f, v in [(f'SLOPE({Y},{X})', m), (f'INTERCEPT({Y},{X})', b), (f'RSQ({Y},{X})', o['r2']), (f'STEYX({Y},{X})', o['s']), (f'PEARSON({X},{Y})', r), (f'CORREL({Y},{X})', r), (f'FORECAST.LINEAR({q},{Y},{X})', m * Fr(q) + b), (f'FORECAST(1,{Y},{X})', m + b), (f'COVARIANCE.P({X},{Y})', cov / n), (f'COVAR({X},{Y})', cov / n), (f'COVARIANCE.S({X},{Y})', cov / (n - 1))]: add('=' + f, float(v), c)
    add(f'=LINEST({Y},{X},TRUE,TRUE)', M(linest(o, [x], True)), c); z = ols(y, [x], False); add(f'=LINEST({Y},{X},FALSE,TRUE)', M(linest(z, [x], False)), c); add(f'=TREND({Y},{X},{q},FALSE)', float(z['b'][0] * Fr(q)), c); add(f'=TREND({Y},{X})', M([[float(m * Fr(v) + b)] for v in x]), c); add(f'=TREND({Y},,{{1,20}})', M([[float(ols(y, [list(range(1, n + 1))])['b'][0] * v + ols(y, [list(range(1, n + 1))])['b'][1]) for v in (1, 20)]]), c)
    g = [round(random.uniform(.5, 90), 2) for _ in range(n)]; c = {**col(0, g), **col(1, x)}; o = ols([math.log(v) for v in g], [x]); m, b = map(float, o['b'])
    if abs(m) < 5: add(f'=LOGEST({Y},{X},TRUE,TRUE)', M(linest(o, [x], True, math.exp)), c); add(f'=GROWTH({Y},{X},{{3;4}})', M([[math.exp(3 * m + b)], [math.exp(4 * m + b)]]), c); z = ols([math.log(v) for v in g], [x], False); add(f'=LOGEST({Y},{X},FALSE)', M([[math.exp(z['b'][0]), 1]]), c)
for t in range(25):  # several variables, beside each other and below each other
    k = random.randint(2, 4); n = k + random.randint(3, 9); xs = [[random.randint(-9, 30) for _ in range(n)] for _ in range(k)]; y = [num1() for _ in range(n)]; o = ols(y, xs); N = [[random.randint(-5, 9) for _ in range(k)] for _ in range(3)]
    c = col(0, y); [c.update(col(1 + j, v)) for j, v in enumerate(xs)]; w = lambda r: float(sum(Fr(v) * b for v, b in zip(r + [1], o['b']))); lit = lambda rows: '{' + ';'.join(','.join(map(str, r)) for r in rows) + '}'
    R_ = f'B1:{letter(k)}{n}'; add(f'=LINEST(A1:A{n},{R_},,TRUE)', M(linest(o, xs, True)), c); add(f'=TREND(A1:A{n},{R_},{lit(N)})', M([[w(r)] for r in N]), c); z = ols(y, xs, False); add(f'=LINEST(A1:A{n},{R_},FALSE,1)', M(linest(z, xs, False)), c)
    c = {f'{letter(i)}1': v for i, v in enumerate(y)}; c.update({f'{letter(i)}{j + 2}': v for j, x in enumerate(xs) for i, v in enumerate(x)}); add(f'=LINEST(A1:{letter(n - 1)}1,A2:{letter(n - 1)}{k + 1})', M([[float(b) for b in o['b'][:k][::-1]] + [float(o['b'][k])]]), c); add(f'=TREND(A1:{letter(n - 1)}1,A2:{letter(n - 1)}{k + 1},{lit(zip(*N))})', M([[w(r) for r in N]]), c)
for t in range(30):
    n = random.randint(4, 15); l = [num1() for _ in range(n)]; c = col(0, l); r = f'A1:A{n}'; m, p = mom(l); s1, s0 = p(2) / (n - 1), p(2) / n
    if not s0: continue
    add(f'=DEVSQ({r})', float(p(2)), c); add(f'=AVEDEV({r})', float(sum(abs(Fr(x) - m) for x in l) / n), c); add(f'=SKEW({r})', float(p(3)) * n / ((n - 1) * (n - 2)) / float(s1) ** 1.5, c); add(f'=SKEW.P({r})', float(p(3)) / n / float(s0) ** 1.5, c)
    add(f'=KURT({r})', float(Fr(n * (n + 1), (n - 1) * (n - 2) * (n - 3)) * p(4) / s1 ** 2 - Fr(3 * (n - 1) ** 2, (n - 2) * (n - 3))), c); part = random.choice([0, .1, .2, .25, .3, .5, .75, .9]); k = int(Fr(str(part)) * n / 2); s = sorted(l); add(f'=TRIMMEAN({r},{part})', float(sum(fr(s[k:n - k])) / (n - 2 * k)), c)
    add(f'=STANDARDIZE({l[0]},AVERAGE({r}),STDEV.S({r}))', float(Fr(l[0]) - m) / math.sqrt(s1), c); g = [abs(x) + 1 for x in l]; c2 = col(0, g); add(f'=GEOMEAN({r})', math.exp(math.fsum(map(math.log, g)) / n), c2); add(f'=HARMEAN({r})', float(n / sum(1 / Fr(x) for x in g)), c2)
    k = random.choice([.05, .1, .25, .5, .8, .95]); add(f'=PERCENTILE.EXC({r},{k})', pct_exc(l, k), c); k = random.randint(0, 4); add(f'=QUARTILE.EXC({r},{k})', pct_exc(l, k / 4), c)
    w = [random.randint(1, 9) for _ in range(n)]; s = sorted(w); c = col(0, w); q = random.choice([random.choice(w), random.randint(0, 10), round(random.uniform(1, 9), 1)]); d = random.choice([None, 1, 2, 5])
    # by its definition: how many are below, and between two values the last of the lower ones and the first of the higher, in proportion
    if q < s[0] or q > s[-1]: pl = None
    elif q in s: pl = Fr(s.index(q))
    else: lo = max(v for v in s if v < q); hi = min(v for v in s if v > q); a_ = len(s) - 1 - s[::-1].index(lo); pl = a_ + (Fr(str(q)) - lo) / (hi - lo)
    cut = lambda v: math.floor(v * 10 ** (d or 3)) / 10 ** (d or 3); tail = '' if d is None else f',{d}'; add(f'=PERCENTRANK.INC({r},{q}{tail})', NA if pl is None else cut(pl / (n - 1)), c); add(f'=PERCENTRANK({r},{q}{tail})', NA if pl is None else cut(pl / (n - 1)), c); add(f'=PERCENTRANK.EXC({r},{q}{tail})', NA if pl is None else cut((pl + 1) / (n + 1)), c)
    b = [random.randint(0, 10) for _ in range(random.randint(1, 5))]; c.update(col(1, b)); u = sorted(set(b)); f = []  # each number counts at the smallest limit not below it, a limit given twice at its first place
    for i, v in enumerate(b): f.append(0 if v in b[:i] else sum(x <= v and not any(x <= z < v for z in u) for x in w))
    add(f'=FREQUENCY({r},B1:B{len(b)})', M([[v] for v in f + [sum(x > u[-1] for x in w)]]), c); mx_ = max(w.count(v) for v in w); md = [v for v in dict.fromkeys(w) if w.count(v) == mx_]; add(f'=MODE.MULT({r})', M([[v] for v in md]) if mx_ > 1 else NA, c); add(f'=MODE({r})', md[0] if mx_ > 1 else NA, c)
    l = [random.choice([1, 2.5, -3, 'pear', True, False, 7]) for _ in range(n)]; v = [float(x) if is_n(x) else float(x is True) for x in l]; c = col(0, l)
    for f, g in [('STDEVA', statistics.stdev), ('STDEVPA', statistics.pstdev), ('VARA', statistics.variance), ('VARPA', statistics.pvariance)]: add(f'={f}({r})', g(v), c)
# ---- distributions ----
def dist(f, v): add(f'={f}', float(v))
def small(f, lg): add(f'=LOG10({f})', float(lg) / math.log(10))  # lg: scipy's logarithm of it
for t in range(40):
    x, m, s = round(random.uniform(-40, 60), 2), random.randint(-5, 20), round(random.uniform(.5, 15), 2); p = random.choice([round(random.random(), 3) or .5, 1e-6, .999999, .5, .975]); n = random.choice([1, 2, 3, 5, 10, 29.9, 100, 5000]); k = int(n); tt = round(random.uniform(-6, 6), 2)
    dist(f'NORM.DIST({x},{m},{s},TRUE)', ss.norm.cdf(x, m, s)); dist(f'NORMDIST({x},{m},{s},FALSE)', ss.norm.pdf(x, m, s)); dist(f'NORM.INV({p},{m},{s})', ss.norm.ppf(p, m, s)); dist(f'NORM.S.INV({p})', ss.norm.ppf(p)); dist(f'NORM.S.DIST({tt},TRUE)', ss.norm.cdf(tt)); dist(f'NORMSDIST({tt})', ss.norm.cdf(tt)); dist(f'NORM.S.DIST({tt},FALSE)', ss.norm.pdf(tt))
    dist(f'T.DIST({tt},{n},TRUE)', ss.t.cdf(tt, k)); dist(f'T.DIST({tt},{n},FALSE)', ss.t.pdf(tt, k)); dist(f'T.DIST.RT({tt},{n})', ss.t.sf(tt, k)); dist(f'T.DIST.2T({abs(tt)},{n})', 2 * ss.t.sf(abs(tt), k)); dist(f'TDIST({abs(tt)},{n},1)', ss.t.sf(abs(tt), k)); dist(f'T.INV({p},{n})', ss.t.ppf(p, k)); dist(f'TINV({p},{n})', ss.t.isf(p / 2, k))
    n = random.choice([1, 5, 12, 40, 1000, 200000]); p = random.choice([0, .01, .3, .5, .77, 1, round(random.random(), 3)]); k = min(n, max(0, round(n * p + random.uniform(-2, 2) * math.sqrt(n * p * (1 - p) + 1)))); dist(f'BINOM.DIST({k},{n},{p},TRUE)', ss.binom.cdf(k, n, p)); dist(f'BINOMDIST({k},{n},{p},FALSE)', ss.binom.pmf(k, n, p))
    m = random.choice([0, .5, 3, 20.5, 900, 1e6]); k = max(0, round(m + random.uniform(-2, 2) * math.sqrt(m + 1))); dist(f'POISSON.DIST({k},{m:.10g},TRUE)', ss.poisson.cdf(k, m)); dist(f'POISSON({k},{m:.10g},FALSE)', ss.poisson.pmf(k, m)); l = round(random.uniform(.01, 5), 2); x = round(random.uniform(0, 4), 2); dist(f'EXPON.DIST({x},{l},TRUE)', -math.expm1(-l * x)); dist(f'EXPONDIST({x},{l},FALSE)', l * math.exp(-l * x))
    p = random.choice([.01, .05, .1, .5]); s = round(random.uniform(.5, 9), 1); n = random.randint(2, 90); dist(f'CONFIDENCE.NORM({p},{s},{n})', ss.norm.isf(p / 2) * s / math.sqrt(n)); dist(f'CONFIDENCE({p},{s},{n})', ss.norm.isf(p / 2) * s / math.sqrt(n)); dist(f'CONFIDENCE.T({p},{s},{n})', ss.t.isf(p / 2, n - 1) * s / math.sqrt(n))
for z in [5, 9.5, 20, 37]: small(f'NORM.S.DIST(-{z},TRUE)', ss.norm.logcdf(-z)); small(f'T.DIST.RT({z},7)', math.log(ss.t.sf(z, 7))); small(f'T.DIST.2T({z},300)', math.log(2 * ss.t.sf(z, 300)))
for p in [1e-12, 1e-50, 1e-290]: dist(f'NORM.S.INV({p})', ss.norm.ppf(p)); small(f'T.INV.2T({p},1)', -math.log(math.tan(math.pi * p / 2)))
small('BINOM.DIST(3,1000,0.5,TRUE)', ss.binom.logcdf(3, 1000, .5)); small('POISSON.DIST(2,400,TRUE)', ss.poisson.logcdf(2, 400)); dist('T.INV.2T(0.05,1E10)', ss.norm.isf(.025) + 2.3722712e-10); dist('T.DIST(1,1E10,TRUE)', ss.norm.cdf(1))
for t in range(35):  # tests
    n, m = random.randint(3, 12), random.randint(3, 12); x, y, z = [num1() for _ in range(n)], [num1() for _ in range(m)], [num1() for _ in range(n)]; c = {**col(0, x), **col(1, y), **col(2, z)}; X, Y, Z = f'A1:A{n}', f'B1:B{m}', f'C1:C{n}'; s = random.choice([1, 2])
    for k, v in [(1, ss.ttest_rel(x, z).pvalue), (2, ss.ttest_ind(x, y).pvalue), (3, ss.ttest_ind(x, y, equal_var=False).pvalue)]: add(f'=T.TEST({X},{Z if k == 1 else Y},{s},{k})', v * s / 2, c)
    add(f'=TTEST({Y},{X},2,3)', ss.ttest_ind(x, y, equal_var=False).pvalue, c); f = statistics.variance(x) / statistics.variance(y); p = ss.f.sf(f, n - 1, m - 1); add(f'=F.TEST({X},{Y})', 2 * min(p, 1 - p), c); add(f'=FTEST({Y},{X})', 2 * min(p, 1 - p), c)
    u = random.randint(-5, 40); add(f'=Z.TEST({X},{u})', ss.norm.sf((statistics.mean(x) - u) / (statistics.stdev(x) / math.sqrt(n))), c); add(f'=ZTEST({X},{u},25)', ss.norm.sf((statistics.mean(x) - u) / (25 / math.sqrt(n))), c)
    h, w = random.choice([(2, 2), (3, 2), (1, 5), (4, 1), (3, 4)]); O = [[random.randint(1, 60) for _ in range(w)] for _ in range(h)]; E_ = [[round(v * random.uniform(.7, 1.4) + 1, 1) for v in r] for r in O]; c = {f'{letter(j)}{i + 1}': v for i, r in enumerate(O) for j, v in enumerate(r)}; c.update({f'{letter(j)}{i + 6}': v for i, r in enumerate(E_) for j, v in enumerate(r)})
    df = (h - 1) * (w - 1) if h > 1 and w > 1 else h * w - 1; add(f'={random.choice(["CHISQ.TEST", "CHITEST"])}(A1:{letter(w - 1)}{h},A6:{letter(w - 1)}{h + 5})', ss.chi2.sf(sum((o - e) ** 2 / e for a, b in zip(O, E_) for o, e in zip(a, b)), df), c)
# ---- the examples on Microsoft's pages, to the digits given there, and the edges ----
rd = lambda f, d: f'ROUND({f},{d})'
HOUSE = [(2310, 2, 2, 20, 142000), (2333, 2, 2, 12, 144000), (2356, 3, 1.5, 33, 151000), (2379, 3, 2, 43, 150000), (2402, 2, 3, 53, 139000), (2425, 4, 2, 23, 169000), (2448, 2, 1.5, 99, 126000), (2471, 2, 2, 34, 142900), (2494, 3, 3, 23, 163000), (2517, 4, 4, 55, 169000), (2540, 2, 3, 22, 149000)]
c = {f'{letter(j)}{i + 2}': v for i, r in enumerate(HOUSE) for j, v in enumerate(r)}
for i, (v, d) in enumerate([(-234.2371645, 7), (13.26801148, 8), (0.996747993, 9), (459.7536742, 7), (1732393319, 0)]): add('=' + rd(f'INDEX(LINEST(E2:E12,A2:D12,TRUE,TRUE),{i + 1},1)', d), v, c)
add('=ROUND(SLOPE(A1:A7,B1:B7),6)', .305556, {**col(0, [2, 3, 9, 1, 8, 7, 5]), **col(1, [6, 5, 11, 7, 5, 4, 4])}); c = {**col(0, [11, 12, 13, 14, 15, 16, 17, 18]), **col(1, [33100, 47300, 69000, 102000, 150000, 220000])}; add('=ROUND(GROWTH(B1:B6,A1:A6),0)', M([[v] for v in (32618, 47729, 69841, 102197, 149542, 218822)]), c); add('=ROUND(GROWTH(B1:B6,A1:A6,A7:A8),0)', M([[320197], [468536]]), c)
add('=MODE.MULT(A1:A12)', M([[1], [2], [3]]), col(0, [1, 2, 3, 4, 3, 2, 1, 2, 3, 5, 6, 1])); add('=MODE(A1:A13)', 16, col(0, [16, 7, 7, 16, 20, 16, 0, 7, 20, 20, 20, 7, 16])); add('=ROUND(SKEW.P(A1:A10),6)', .303193, col(0, [3, 4, 5, 2, 3, 4, 5, 6, 4, 7])); add('=ROUND(STANDARDIZE(42,40,1.5),8)', 1.33333333)
c = col(0, [13, 12, 11, 8, 4, 3, 2, 1, 1, 1]); [add(f'=PERCENTRANK.INC(A1:A10,{x})', v, c) for x, v in [(2, .333), (4, .555), (8, .666), (5, .583)]]; c = {**col(0, [58, 11, 10]), **col(1, [35, 25, 23]), **col(2, [45.35, 17.56, 16.09]), **col(3, [47.65, 18.44, 16.91])}; add('=ROUND(CHISQ.TEST(A1:B3,C1:D3),7)', .0003082, c)
add('=ROUND(T.TEST(A1:A9,B1:B9,2,1),6)', .196016, {**col(0, [3, 4, 5, 8, 9, 1, 2, 4, 5]), **col(1, [6, 19, 3, 2, 14, 4, 5, 17, 1])}); c = col(0, [3, 6, 7, 8, 6, 5, 4, 2, 1, 9]); add('=ROUND(Z.TEST(A1:A10,4),6)', .090574, c); add('=ROUND(2*MIN(Z.TEST(A1:A10,6),1-Z.TEST(A1:A10,6)),6)', .273913, c); add('=ROUND(F.TEST(A1:A5,B1:B5),8)', .64831785, {**col(0, [6, 7, 9, 15, 21]), **col(1, [20, 28, 31, 38, 40])})
E6 = {'A1': 1, 'A2': 2, 'A3': 3, 'A4': 4, 'B1': 2, 'B2': 4, 'B3': 6, 'B4': 8, 'C1': 5, 'C2': 5, 'C3': 5, 'C4': 5, 'D1': 1, 'D2': 'x', 'D4': 7, 'E1': 3, 'E2': '=1/0', 'E3': 4, 'E4': 5, 'F1': 2, 'F2': 9, 'F3': 4, 'F4': 1, 'G1': '=""', 'G2': 6}
for f, w in [('SLOPE(A1:A4,C1:C4)', DIV), ('SLOPE(A1:A4,B1:B3)', NA), ('SLOPE(A1:A4,H1:H4)', NA), ('SLOPE(A1:A1,B1:B1)', DIV), ('SLOPE(A1:A4,D1:D4)', .5), ('SLOPE(A1:A4,E1:E4)', DIV), ('CORREL(A1:A4,E1:E4)', DIV), ('CORREL(A1:A4,C1:C4)', DIV), ('PEARSON(A1:A4,B1:B4)', 1), ('RSQ(A1:A4,C1:C4)', DIV), ('STEYX(A1:A2,B1:B2)', DIV), ('STEYX(A1:A4,B1:B4)', 0), ('SLOPE(A:A,B:B)', .5), ('SLOPE(A1:A4,{2,4,6,8})', .5), ('FORECAST("x",A1:A4,B1:B4)', VALU), ('FORECAST({10;12},A1:A4,B1:B4)', M([[5], [6]])), ('COVARIANCE.S(A1:A1,B1:B1)', DIV), ('COVARIANCE.P(H1:H3,H1:H3)', DIV),
             ('LINEST(A1:A4,B1:B4)', M([[.5, 0]])), ('LINEST(B1:B4)', M([[2, 0]])), ('LINEST(A1:A4,D1:D4)', VALU), ('LINEST(A1:A4,E1:E4)', DIV), ('LINEST(A1:A4,B1:B3)', err('#REF!')), ('LINEST(F1:F4,A1:B4,TRUE,FALSE)', M([[0, -.8, 6]])), ('LINEST(F1:F4,HSTACK(A1:A4,A1:A4^2))', M([[-2.5, 11.7, -6.5]])), ('LINEST(F1:F4,A1:A4^{1,2})', M([[-2.5, 11.7, -6.5]])), ('LINEST(A1:A4,B1:B4,TRUE,TRUE)', M([[.5, 0], [0, 0], [1, 0], [NUMB, 2], [5, 0]])), ('LINEST(C1:C4,A1:A4)', M([[0, 5]])), ('LINEST({0,0},{1,1})', M([[0, 0]])), ('LOGEST({1,2,-1})', NUMB), ('GROWTH({1,0,1})', NUMB), ('LOGEST({2,4,8})', M([[2, 1]])), ('TREND(A1:A4,B1:B4,{10,12;14,16})', M([[5, 6], [7, 8]])), ('TREND(A1:A4,A1:B4,{1,2,3})', err('#REF!')), ('SUM(TREND(A1:A4,B1:B4))', 10), ('INDEX(LINEST(A1:A4,B1:B4),2)+1', 1), ('SUM(LINEST(F1:F4,A1:A4)*{5,1})', 2),
             ('FREQUENCY(A1:B4,{3,1})', M([[3], [1], [4]])), ('FREQUENCY(A1:B4,3)', M([[4], [4]])), ('FREQUENCY(A1:B4,H1:H3)', 8), ('FREQUENCY(H1:H3,{1,2})', M([[0], [0], [0]])), ('FREQUENCY(D1:D4,{1})', M([[1], [1]])), ('FREQUENCY(E1:E4,1)', DIV), ('FREQUENCY({1,2,2,3},{2,2,3})', M([[3], [0], [1], [0]])), ('SUM(--(FREQUENCY({7,7,9,2},{7,7,9,2})>0))', 3), ('MODE.MULT(A1:A4)', NA), ('MODE.MULT({2,2})', 2), ('TRANSPOSE(MODE.MULT({5,3,5,3}))', M([[5, 3]])),
             ('GEOMEAN(1,0)', NUMB), ('GEOMEAN(H1)', NUMB), ('HARMEAN(-1,2)', NUMB), ('GEOMEAN(2,8)', 4), ('TRIMMEAN(A1:A4,1)', NUMB), ('TRIMMEAN(A1:A4,-0.1)', NUMB), ('TRIMMEAN(A1:A4,{0,0.5})', M([[2.5, 2.5]])), ('AVEDEV(H1:H2)', NUMB), ('DEVSQ(5)', 0), ('SKEW(1,2)', DIV), ('SKEW(0.1,0.1,0.1)', DIV), ('KURT(1,2,3)', DIV), ('SKEW.P(1,2)', DIV), ('STANDARDIZE(1,2,0)', NUMB), ('STANDARDIZE(A1:A3,2,2)', M([[-.5], [0], [.5]])),
             ('PERCENTRANK(A1:A4,9)', NA), ('PERCENTRANK(A1:A4,2,0)', NUMB), ('PERCENTRANK(H1:H3,1)', NUMB), ('PERCENTRANK(5,5)', 1), ('PERCENTRANK.EXC(A1:A4,A1:A4)', M([[.2], [.4], [.6], [.8]])), ('PERCENTRANK({1,1,3},2)', .75), ('PERCENTILE.EXC(A1:A4,0)', NUMB), ('PERCENTILE.EXC(A1:A4,0.1)', NUMB), ('QUARTILE.EXC(A1:A4,{1,2,3})', M([[1.25, 2.5, 3.75]])), ('QUARTILE.EXC(A1:A4,4)', NUMB),
             ('AVERAGEA(G1:G2)', 3), ('MINA(G1:G2)', 0), ('MAXA(G1:G1)', 0), ('VARA(G1:G2)', 18), ('STDEVA(1)', DIV), ('VARPA(1)', 0), ('STDEVA(E1:E4)', DIV),
             ('NORM.DIST(1,0,0,TRUE)', NUMB), ('NORM.INV(0,0,1)', NUMB), ('NORM.INV(1,0,1)', NUMB), ('NORM.INV(0.5,3,2)', 3), ('NORM.S.INV("x")', VALU), ('NORM.S.DIST(0,TRUE)', .5), ('NORM.S.DIST(-50,TRUE)', 0), ('NORM.S.DIST(1E+200,TRUE)', 1), ('SUM(NORM.S.DIST({-1,1},TRUE))', 1), ('T.DIST(1,0.9,TRUE)', NUMB), ('T.DIST.2T(-1,5)', NUMB), ('T.DIST.2T(0,5)', 1), ('T.DIST(0,5,TRUE)', .5), ('TDIST(1,5,3)', NUMB), ('TDIST(-1,5,1)', NUMB), ('T.INV(0,5)', NUMB), ('T.INV(0.5,5)', 0), ('T.INV.2T(1,5)', 0), ('T.INV.2T(1.1,5)', NUMB), ('T.INV(0.75,1)', 1), ('T.DIST.RT(-1,1)', .75),
             ('BINOM.DIST(-1,5,0.5,TRUE)', NUMB), ('BINOM.DIST(6,5,0.5,TRUE)', NUMB), ('BINOM.DIST(1,5,1.5,TRUE)', NUMB), ('BINOM.DIST(2.9,4.9,0.5,FALSE)', .375), ('BINOM.DIST({0;1;2},2,0.5,FALSE)', M([[.25], [.5], [.25]])), ('POISSON.DIST(-1,2,TRUE)', NUMB), ('POISSON.DIST(1,-2,TRUE)', NUMB), ('POISSON.DIST(0,0,TRUE)', 1), ('EXPON.DIST(-1,1,TRUE)', NUMB), ('EXPON.DIST(1,0,TRUE)', NUMB), ('CHISQ.TEST(A1:A4,B1:B3)', NA), ('CHISQ.TEST(A1,B1)', NA), ('CHISQ.TEST(A1:A2,H1:H2)', None), ('CHISQ.TEST({1,2},{0,3})', DIV), ('CHISQ.TEST(A1:A4,A1:A4)', 1), ('F.TEST(A1:A4,C1:C4)', DIV), ('F.TEST(A1,B1:B4)', DIV), ('F.TEST(A1:A4,A1:A4)', 1),
             ('T.TEST(A1:A4,B1:B3,2,1)', NA), ('T.TEST(A1:A4,B1:B4,3,1)', NUMB), ('T.TEST(A1:A4,B1:B4,1,4)', NUMB), ('T.TEST(A1:A4,B1:B4,"x",1)', VALU), ('T.TEST(A1:A4,A1:A4,2,1)', DIV), ('T.TEST(A1:A4,A1:A4,2,2)', 1), ('T.TEST(A1:A1,B1:B1,2,2)', DIV), ('Z.TEST(H1:H3,1)', NA), ('Z.TEST(C1:C4,1)', DIV), ('Z.TEST(5,5)', DIV), ('Z.TEST(5,5,2)', .5), ('Z.TEST(A1:A4,2.5,0)', NUMB), ('CONFIDENCE.NORM(0,1,5)', NUMB), ('CONFIDENCE.NORM(0.05,0,5)', NUMB), ('CONFIDENCE.NORM(0.05,1,0.9)', NUMB), ('CONFIDENCE.T(0.05,1,1)', DIV),
             ('LET(r,LINEST(A1:A4,B1:B4),INDEX(r,1)*10)', 5), ('BYCOL(A1:B4,DEVSQ)', M([[5, 20]])), ('MAP({1,2},LAMBDA(z,ROUND(NORM.S.DIST(z,TRUE),4)))', M([[.8413, .9772]]))]:
    if w is not None: add('=' + f, w, E6)
# ---- item 7: money. The rules: Microsoft's pages for CUMIPMT, CUMPRINC, PPMT, XIRR, XNPV, MIRR, IRR, EFFECT, NOMINAL, RRI, PDURATION, DOLLARDE, DB, DDB, VDB and SYD, whose
# examples ("MS") are here; IPMT's page could not be read. Loans are paid off here month by month and depreciation is taken year by year, in exact fractions (the
# engine has closed forms); rates are found by halving with 60 digits (the engine goes by Newton's way first) ----
import decimal
random.seed(17007)
Dc = decimal.Decimal; decimal.getcontext().prec = 60
def loan(r, n, pv, fv, t):  # exact: [(interest, principal)] of each payment, and the payment
    r, pv, fv = Fr(str(r)), Fr(str(pv)), Fr(str(fv)); a = lambda p: owed_end(p)
    def owed_end(p):
        b = pv
        for k in range(n):
            b = (b + p) * (1 + r) if t else b * (1 + r) + p
        return b
    e0, e1 = owed_end(Fr(0)), owed_end(Fr(1)); p = (-fv - e0) / (e1 - e0); b, o = pv, []   # what is owed at the end is -fv, and it grows straight with p
    for k in range(n):
        i = Fr(0) if t and k == 0 else -b * r if not t else -(b * r)
        o.append((i, p - i)); b += p - i
    return p, o
for _ in range(60):
    r = random.choice([0, .005, .0075, .01, .08, .1, .25, -.01, round(random.uniform(0, .03), 4)]); n = random.choice([1, 2, 7, 12, 24, 60, 120]); pv = random.choice([1000, 125000, -5000, 8000.5]); fv = random.choice([0, 0, 0, -500, 2500]); t = random.choice([0, 0, 1])
    p, o = loan(r, n, pv, fv, t); tail = f',{fv},{t}' if fv or t else ''; add(f'=PMT({r},{n},{pv}{tail})', float(p))
    for k in {1, n, random.randint(1, n), max(1, n - 1)}: add(f'=IPMT({r},{k},{n},{pv}{tail})', float(o[k - 1][0])); add(f'=PPMT({r},{k},{n},{pv}{tail})', float(o[k - 1][1]))
    if r > 0 and pv > 0:
        p, o = loan(r, n, pv, 0, t); a_, b_ = sorted([random.randint(1, n), random.randint(1, n)]); add(f'=CUMIPMT({r},{n},{pv},{a_},{b_},{t})', float(sum(x[0] for x in o[a_ - 1:b_]))); add(f'=CUMPRINC({r},{n},{pv},{a_},{b_},{t})', float(sum(x[1] for x in o[a_ - 1:b_])))
        add(f'=ROUND(SUM(IPMT({r},SEQUENCE({n}),{n},{pv},0,{t}))-CUMIPMT({r},{n},{pv},1,{n},{t}),6)', 0)
    q = 1 + Fr(str(r)); m = random.randint(-300, -1); add(f'=FV({r},{n},{m},{pv},{t})', -float(Fr(str(pv)) * q ** n + m * sum(q ** (k + t) for k in range(n)))); add(f'=PV({r},{n},{m},{fv},{t})', -float((fv + m * sum(q ** (k + t) for k in range(n))) / q ** n))
def root(f, lo, hi):  # f changes its sign once between the two
    lo, hi = Dc(lo), Dc(hi); s = f(lo) > 0; assert s != (f(hi) > 0)
    for _ in range(180):
        m = (lo + hi) / 2; lo, hi = (m, hi) if (f(m) > 0) == s else (lo, m)
    return float((lo + hi) / 2)
npv = lambda v, t: lambda r: sum(Dc(str(x)) * (1 + r) ** -Dc(k) for x, k in zip(v, t))
for i in range(60):  # one payment in and others back: one rate and no more
    n = random.randint(1, 14); v = [-random.randint(100, 90000)] + [random.choice([0, random.randint(1, 30000), random.randint(1, 9000)]) for _ in range(n)]
    if not any(v[1:]): v[1] = 7
    if i % 3 == 0: v = [-x for x in v]
    if i % 5 == 0: v = [0, 0] + v
    c = col(0, v); r = f'A1:A{len(v)}'; w = root(npv(v, range(len(v))), '-0.9999999', 5000); add(f'=IRR({r})', w, c); add(f'=IRR({r},{random.choice([-.5, 0, .3, 2])})', w, c)
    d0 = random.randint(36000, 47000); ds = [d0] + [d0 + random.randint(0, 2500) for _ in v[1:]]; c.update(col(1, ds)); T = [Fr(d - d0, 365) for d in ds]; q = f'B1:B{len(v)}'; t_ = [Dc(x.numerator) / Dc(x.denominator) for x in T]; u = round(random.uniform(-.3, .9), 3)
    add(f'=XNPV({u},{r},{q})', float(npv(v, t_)(Dc(str(u)))), c)
    if npv(v, t_)(Dc('-0.9999999')) * npv(v, t_)(Dc(5000)) < 0: add(f'=XIRR({r},{q})', root(npv(v, t_), '-0.9999999', 5000), c)
    n1 = len(v) - 1; f_, g_ = random.choice([.05, .1, .12]), random.choice([.08, .14, .02]); P_ = sum(Fr(x) * (1 + Fr(str(g_))) ** (n1 - k) for k, x in enumerate(v) if x > 0); N_ = sum(-Fr(x) / (1 + Fr(str(f_))) ** k for k, x in enumerate(v) if x < 0); add(f'=MIRR({r},{f_},{g_})', float(P_ / N_) ** (1 / n1) - 1, c)
for i in range(50):
    n = random.choice([3, 12, 48, 120, 360]); pv = random.randint(500, 90000); p = -round(pv / n * random.uniform(.4, 2.5), 2); t = random.choice([0, 1]); fv = random.choice([0, 0, -round(pv * .1)])
    f = lambda r: Dc(pv) * (1 + r) ** n + Dc(str(p)) * (1 + r * t) * (Dc(n) if not r else ((1 + r) ** n - 1) / r) + Dc(fv)
    if t and -p >= pv: continue
    add(f'=RATE({n},{p},{pv},{fv},{t})', root(f, '-0.999', 900)); r = round(random.uniform(.001, .2), 4); q = 1 + r; x = p * (1 + r * t) / r; k = (x - fv) / (x + pv); add(f'=NPER({r},{p},{pv},{fv},{t})', float((Dc(str(p)) * (1 + Dc(str(r)) * t) / Dc(str(r)) - fv).__truediv__(Dc(str(p)) * (1 + Dc(str(r)) * t) / Dc(str(r)) + pv).ln() / (1 + Dc(str(r))).ln()) if k > 0 else NUMB)
    r = round(random.uniform(.001, .4), 4); k = random.choice([1, 2, 4, 12, 52, 365]); D1 = Dc(str(r)); add(f'=EFFECT({r},{k})', float((1 + D1 / k) ** k - 1)); add(f'=NOMINAL({r},{k}.9)', float(k * ((1 + D1) ** (Dc(1) / k) - 1))); add(f'=RRI({k},{pv},{-p})', float((Dc(str(-p)) / pv) ** (Dc(1) / k) - 1)); add(f'=PDURATION({r},{pv},{pv * 3})', float(Dc(3).ln() / (1 + D1).ln()))
def vdb(v, s, l, x, y, f, keep=False):  # year by year; a part of a year has that part of its year's depreciation
    v, s, l, x, y, f = (Fr(str(z)) for z in (v, s, l, x, y, f)); left, out, i = v, Fr(0), 0
    while i < l:
        d = min(left * f / l, left - s); line = (left - s) / (l - i); d = d if keep else max(d, line); out += d * max(Fr(0), min(y, Fr(i + 1)) - max(x, Fr(i))); left -= d; i += 1
    return float(out)
for _ in range(70):
    v = random.randint(1000, 90000); s = random.choice([0, v // 10, v // 4, 1]); l = random.choice([3, 5, 10, 24, 120]); f = random.choice([1, 1.5, 2, 2, 3, 5]); k = random.randint(1, l); a_, b_ = sorted([random.randint(0, l), random.randint(0, l)]); c_, d_ = sorted([round(random.uniform(0, l), 2), round(random.uniform(0, l), 2)])
    add(f'=DDB({v},{s},{l},{k},{f})', vdb(v, s, l, k - 1, k, f, True)); add(f'=VDB({v},{s},{l},{a_},{b_},{f})', vdb(v, s, l, a_, b_, f)); add(f'=VDB({v},{s},{l},{c_},{d_},{f})', vdb(v, s, l, c_, d_, f)); add(f'=VDB({v},{s},{l},{a_},{b_},{f},TRUE)', vdb(v, s, l, a_, b_, f, True)); add(f'=VDB({v},{s},{l},0,{l})', float(v - s))
    add(f'=SYD({v},{s},{l},{k})', float(Fr((v - s) * (l - k + 1), l * (l + 1) // 2))); add(f'=SLN({v},{s},{l})', (v - s) / l)
    m = random.randint(1, 12); r = Fr(round((1 - (s / v) ** (1 / l)) * 1000), 1000); left, o = Fr(v), []
    for j in range(1, l + 2): dp = left * r * (m if j == 1 else 12 - m if j == l + 1 else 12) / 12; left -= dp; o.append(float(dp))
    k = random.choice([1, 2, l, l + (m < 12)]); add(f'=DB({v},{s},{l},{k},{m})', o[k - 1])
    w = random.randint(0, 99); f = random.choice([2, 4, 8, 16, 32, 10, 100, 64]); n = random.randint(0, f - 1); dg = 10 ** len(str(f - 1)); add(f'=DOLLARDE({float(w + Fr(n, dg))},{f})', w + n / f); add(f'=DOLLARFR({w + n / f},{f})', float(w + Fr(n, dg)))
for f, d, w in [('CUMIPMT(0.09/12,30*12,125000,13,24,0)', 5, -11135.23213), ('CUMIPMT(0.09/12,360,125000,1,1,0)', 4, -937.5), ('CUMPRINC(0.09/12,360,125000,13,24,0)', 7, -934.1071234), ('CUMPRINC(0.09/12,360,125000,1,1,0)', 8, -68.27827118), ('PPMT(10%/12,1,24,2000)', 2, -75.62), ('PPMT(8%,10,10,200000)', 2, -27598.05), ('XIRR({-10000,2750,4250,3250,2750},{39448,39508,39751,39859,39904},0.1)', 8, .37336253), ('XNPV(0.09,{-10000,2750,4250,3250,2750},{39448,39508,39751,39859,39904})', 2, 2086.65),
                ('MIRR({-120000,39000,30000,21000,37000,46000},10%,12%)', 2, .13), ('MIRR({-120000,39000,30000,21000},10%,12%)', 2, -.05), ('MIRR({-120000,39000,30000,21000,37000,46000},10%,14%)', 2, .13), ('IRR({-70000,12000,15000,18000,21000})', 3, -.021), ('IRR({-70000,12000,15000,18000,21000,26000})', 3, .087), ('IRR({-70000,12000,15000},-10%)', 3, -.444), ('EFFECT(0.0525,4)', 7, .0535427), ('NOMINAL(0.053543,4)', 8, .05250032), ('RRI(96,10000,11000)', 7, .0009933), ('PDURATION(2.5%,2000,2200)', 2, 3.86), ('PDURATION(0.025/12,1000,1200)', 1, 87.6), ('DOLLARDE(1.02,16)', 6, 1.125), ('DOLLARDE(1.1,32)', 6, 1.3125),
                ('DDB(2400,300,3650,1)', 2, 1.32), ('DDB(2400,300,120,1,2)', 2, 40), ('DDB(2400,300,10,1,2)', 2, 480), ('DDB(2400,300,10,2,1.5)', 2, 306), ('DDB(2400,300,10,10)', 2, 22.12), ('VDB(2400,300,3650,0,1)', 2, 1.32), ('VDB(2400,300,120,0,1)', 2, 40), ('VDB(2400,300,10,0,1)', 2, 480), ('VDB(2400,300,120,6,18)', 2, 396.31), ('VDB(2400,300,120,6,18,1.5)', 2, 311.81), ('VDB(2400,300,10,0,0.875,1.5)', 2, 315), ('SYD(30000,7500,10,1)', 2, 4090.91), ('SYD(30000,7500,10,10)', 2, 409.09)] + [(f'DB(1000000,100000,6,{i + 1},7)', 2, w) for i, w in enumerate([186083.33, 259639.42, 176814.44, 120410.64, 81999.64, 55841.76, 15845.10])]: add('=' + rd(f, d), w)
E7 = {'A1': -100, 'A3': 50, 'A4': 80, 'B1': 46000, 'B3': 46365, 'B4': 46730, 'C1': -100, 'C2': 'x', 'C3': 110, 'D1': 100, 'D2': 50, 'E1': 46000, 'E2': 45999, 'F1': 46000, 'F2': 'soon', 'G1': -100, 'G2': '=1/0', 'H1': 46000, 'H2': 46365}
I3 = root(npv([-100, 50, 80], [0, 1, 2]), 0, 1)
for f, w in [('IRR(D1:D2)', NUMB), ('IRR({0,0})', NUMB), ('IRR(J1:J3)', NUMB), ('IRR(A1:A4)', I3), ('IRR(C1:C3)', .1), ('IRR(G1:G2)', DIV), ('IRR({-100,110},-1)', NUMB), ('IRR({-100,110},-2)', NUMB), ('IRR({-100,230,-132})', .1), ('IRR({-100,230,-132},0.25)', .2), ('IRR({-100,10})', -.9), ('IRR({-100,1})', -.99), ('IRR({-1,3000})', 2999), ('IRR({-100,100})', 0), ('IRR({-1,1,-1})', NUMB), ('IRR({-0.000000001,0.000000002})', 1), ('IRR({-1,1E+12})', 1e12 - 1),
             # wrong in 1.6.4 without a word: -138.5 % and -191.5 %
             ('IRR({-70000,12000,15000})', root(npv([-70000, 12000, 15000], [0, 1, 2]), '-0.9', 1)), ('RATE(12,-1000,1000)', root(lambda r: 1000 * (1 + r) ** 12 - 1000 * ((1 + r) ** 12 - 1) / r, '0.5', 2)), ('RATE(10,-100,1000)', 0), ('RATE(10,100,1000)', NUMB), ('RATE(0,-100,1000)', NUMB), ('RATE(1,-3000,1)', 2999), ('RATE(12,-100,1000,0,0,-1)', NUMB),
             ('XIRR(A1:A4,B1:B4)', I3), ('XIRR(A1:A3,B1:B4)', NUMB), ('XIRR(D1:D2,E1:E2)', NUMB), ('XIRR({-5;6},E1:E2)', NUMB), ('XIRR({-5;6},F1:F2)', VALU), ('XIRR(C1:C2,H1:H2)', VALU), ('XIRR(G1:G2,H1:H2)', DIV), ('XIRR(D1:D2,H1:H2)', NUMB), ('XIRR({-100;60},H1:H2)', -.4), ('XIRR({0;-100;110},{46000;46365;46730})', .1), ('XIRR({-100;110},{46000.9;46365.2})', .1), ('XIRR({-100;110},H1:H2,-1)', NUMB), ('XNPV(-1,A1:A4,B1:B4)', NUMB), ('XNPV(0,{5;7},H1:H2)', 12), ('XNPV(-0.5,{0;7},H1:H2)', 14), ('XNPV("x",A1:A4,B1:B4)', VALU), ('XNPV({0;1},{0;8},H1:H2)', M([[8], [4]])), ('XNPV(0.1,A1:A4,B1:B3)', NUMB), ('XNPV(0.1,{TRUE;1},H1:H2)', VALU),
             ('MIRR(D1:D2,0.1,0.1)', DIV), ('MIRR({-1,-2},0.1,0.1)', DIV), ('MIRR(C1:C3,0.1,0.1)', .1), ('NPV(-1,5)', DIV), ('PMT(0.1,0,100)', NUMB), ('PMT(0.01,12,1000,0,5)', float(loan(.01, 12, 1000, 0, 1)[0])), ('PMT(0.1,100000,100)', -10), ('PMT(0.000000001,12,1200)', -(100 + 13 * 1200 * 1e-9 / 24)), ('FV(1E+300,5,1)', NUMB), ('PV(-1,3,5)', NUMB), ('NPER(0.01,-5,1000)', NUMB), ('NPER(0,0,5)', NUMB), ('NPER(0.01,0,-100,200)', math.log(2) / math.log(1.01)),
             ('IPMT(0.1,0,5,100)', NUMB), ('IPMT(0.1,6,5,100)', NUMB), ('IPMT(0,1,5,100)', 0), ('PPMT(0,1,5,100)', -20), ('PPMT(0.1,0.5,5,100)', NUMB), ('IPMT(0.1,{1,2},2,100)', M([[-10, float(loan(.1, 2, 100, 0, 0)[1][1][0])]])), ('PPMT("x",1,5,100)', VALU), ('CUMIPMT(0,5,100,1,2,0)', NUMB), ('CUMIPMT(0.1,0,100,1,2,0)', NUMB), ('CUMIPMT(0.1,5,-100,1,2,0)', NUMB), ('CUMIPMT(0.1,5,100,0,2,0)', NUMB), ('CUMIPMT(0.1,5,100,3,2,0)', NUMB), ('CUMIPMT(0.1,5,100,1,6,0)', NUMB), ('CUMPRINC(0.1,5,100,1,2,2)', NUMB), ('CUMPRINC(0.1,5,100,1,5,1)', -100), ('CUMPRINC(0.1,5,100,1,5,0.5)', NUMB),
             ('EFFECT(0,4)', NUMB), ('EFFECT(0.1,0.9)', NUMB), ('EFFECT("x",4)', VALU), ('NOMINAL(-0.1,4)', NUMB), ('NOMINAL(0.1,0)', NUMB), ('EFFECT(0.000000001,12)', float((1 + Dc('1e-9') / 12) ** 12 - 1)), ('RRI(0,1,2)', NUMB), ('RRI(5,0,2)', NUMB), ('RRI(5,1,-2)', NUMB), ('RRI(5,1,0)', -1), ('RRI(1,-100,-150)', .5), ('PDURATION(0,1,2)', NUMB), ('PDURATION(0.1,0,2)', NUMB), ('PDURATION(0.1,2,1)', math.log(.5) / math.log(1.1)),
             ('DB(100,10,5,0)', NUMB), ('DB(100,10,5,7)', NUMB), ('DB(100,10,5,1,13)', NUMB), ('DB(100,10,5,1,0)', NUMB), ('DB(-1,10,5,1)', NUMB), ('DB(100,-1,5,1)', NUMB), ('DB(100,10,0,1)', NUMB), ('DB(100,0,5,1)', 100), ('DDB(100,10,5,6)', NUMB), ('DDB(100,10,5,0)', NUMB), ('DDB(100,10,5,1,0)', NUMB), ('DDB(100,10,0,1)', NUMB), ('DDB(100,10,2,1)', 90), ('DDB(100,10,2,2)', 0), ('SYD(100,10,5,6)', NUMB), ('SYD(100,10,5,0)', NUMB), ('SYD(100,10,0,1)', NUMB), ('SLN(100,10,0)', DIV), ('SYD(100,10,2,{1;2})', M([[60], [30]])),
             ('VDB(100,10,5,2,1)', NUMB), ('VDB(100,10,5,-1,1)', NUMB), ('VDB(100,10,5,0,6)', NUMB), ('VDB(100,10,5,0,1,0)', NUMB), ('VDB(100,10,5,2,2)', 0), ('VDB(100,10,0,0,0)', NUMB), ('VDB(100,10,2.5,0,2.5)', 90), ('VDB(100,10,5,0,5,,TRUE)', 90), ('VDB(100,0,5,0,5,,TRUE)', 100 * (1 - .6 ** 5)),
             ('DOLLARDE(1.02,-1)', NUMB), ('DOLLARDE(1.02,0.5)', DIV), ('DOLLARDE(1.02,0)', DIV), ('DOLLARDE(-1.02,16)', -1.125), ('DOLLARDE(1.5,1)', 1.5), ('DOLLARDE("x",4)', VALU), ('DOLLARFR(1.125,16.9)', 1.02), ('DOLLARFR(1.125,0)', DIV), ('MAP({1,2},LAMBDA(k,ROUND(PPMT(0.1,k,2,100),4)))', M([[-47.619, -52.381]]))]: add('=' + f, w, E7)
# ---- item 8, first half: more of maths, matrices, number systems, units. The rules: Microsoft's pages for CEILING, CEILING.MATH, CEILING.PRECISE, FLOOR, FLOOR.MATH, FLOOR.PRECISE,
# COMBIN, COMBINA, PERMUT (learn.microsoft.com), FACTDOUBLE, ARABIC, BASE, DECIMAL, BIN2DEC, DEC2BIN, HEX2DEC, HEX2BIN, BITAND, BITLSHIFT, MMULT, MINVERSE, MUNIT, SUMX2MY2, SUMXMY2, SEC, SECH,
# CSC, CSCH, COT, COTH, ACOT, ACOTH, ASINH, ACOSH, COSH, ATANH, ERF and CONVERT, whose examples ("MS") are here; those of the others could not be read. Worked out here with 60 digits
# (decimal), in exact fractions, or by counting; units from what defines each (the pound, the inch, the US gallon and so on) ----
import itertools, re, scipy.special
random.seed(17008)
dx = lambda x: Dc(x).exp(); num8 = lambda lo, hi, k=3: round(random.uniform(lo, hi), k)
for _ in range(40):
    x = num8(-8, 8); D_ = Dc(str(x)); s_, c_ = (dx(D_) - dx(-D_)) / 2, (dx(D_) + dx(-D_)) / 2
    for f, w in [('SINH', s_), ('COSH', c_), ('TANH', s_ / c_), ('SECH', 1 / c_), ('ASINH', (D_ + (D_ * D_ + 1).sqrt()).ln())] + ([('CSCH', 1 / s_), ('COTH', c_ / s_)] if x else []): add(f'={f}({x})', float(w))
    y = Dc(str(num8(1.001, 300))); add(f'=ACOSH({y})', float((y + (y * y - 1).sqrt()).ln())); add(f'=ACOTH({y})', float(((y + 1) / (y - 1)).ln() / 2)); add(f'=ACOTH(-{y})', -float(((y + 1) / (y - 1)).ln() / 2)); z = Dc(str(num8(-.999, .999))); add(f'=ATANH({z})', float(((1 + z) / (1 - z)).ln() / 2))
    x = num8(-30, 30) or 1; add(f'=SEC({x})', 1 / math.cos(x)); add(f'=CSC({x})', 1 / math.sin(x)); add(f'=COT({x})', math.cos(x) / math.sin(x)); add(f'=ACOT({x})', math.pi / 2 - math.atan(x)); y = num8(0, 900); add(f'=SQRTPI({y})', math.sqrt(y * math.pi))
# counted out for small numbers, exact whole numbers for large ones
for n in range(0, 7):
    for k in range(0, 6):
        c_ = lambda g: sum(1 for _ in g); add(f'=COMBIN({n},{k})', c_(itertools.combinations(range(n), k)) if k <= n else NUMB); add(f'=COMBINA({n},{k})', c_(itertools.combinations_with_replacement(range(n), k)) if k <= n else NUMB)
        add(f'=PERMUT({n},{k})', c_(itertools.permutations(range(n), k)) if 0 < n >= k else NUMB); add(f'=PERMUTATIONA({n},{k})', c_(itertools.product(range(n), repeat=k)))
for _ in range(40):
    n = random.randint(20, 1000); k = random.randint(0, min(n, 60)); add(f'=COMBIN({n},{k})', float(math.comb(n, k))); add(f'=COMBIN({n},{n - k})', float(math.comb(n, k))); add(f'=COMBINA({n},{k})', float(math.comb(n + k - 1, k))); add(f'=PERMUT({n}.7,{k}.2)', float(math.perm(n, k)))
    g_ = [random.randint(0, 12) for _ in range(random.randint(1, 6))]; add(f'=MULTINOMIAL({",".join(map(str, g_))})', math.factorial(sum(g_)) / math.prod(map(math.factorial, g_))); add(f'=MULTINOMIAL(A1:A{len(g_)})', math.factorial(sum(g_)) / math.prod(map(math.factorial, g_)), col(0, g_))
    m = random.randint(0, 300); add(f'=FACTDOUBLE({m})', float(math.prod(range(m, 0, -2))))
    q, a_, b_ = num8(-3, 3, 2) or 1, random.randint(0, 4), random.randint(1, 3); l = [num8(-9, 9, 2) for _ in range(random.randint(1, 6))]; add(f'=SERIESSUM({q},{a_},{b_},B1:B{len(l)})', float(sum(Fr(str(v)) * Fr(str(q)) ** (a_ + i * b_) for i, v in enumerate(l))), col(1, l))
    x, y = ([random.choice([0, num8(-50, 50, 1), None, 'x']) for _ in range(5)] for _ in range(2)); p = [(Fr(str(u)), Fr(str(v))) for u, v in zip(x, y) if isinstance(u, (int, float)) and isinstance(v, (int, float))]; c = {k: v for k, v in {**col(0, x), **col(1, y)}.items() if v is not None}
    for f, g in [('SUMX2MY2', lambda u, v: u * u - v * v), ('SUMX2PY2', lambda u, v: u * u + v * v), ('SUMXMY2', lambda u, v: (u - v) ** 2)]: add(f'={f}(A1:A5,B1:B5)', float(sum(g(u, v) for u, v in p)), c)
def steps_(x, m, up): q = Fr(str(x)) / Fr(str(m)); return float((math.ceil(q) if up else math.floor(q)) * Fr(str(m)))
for _ in range(90):
    x = random.choice([num8(-99, 99, 2), num8(-9, 9, 1), num8(-2e6, 2e6, 1)]); m = random.choice([.1, .01, .05, .5, 1, 2, 5, .3, 25]); s = -m if x < 0 and random.random() < .5 else m; mode = random.choice([0, 1, -1])
    add(f'=CEILING({x},{s})', steps_(x, s, True)); add(f'=FLOOR({x},{s})', steps_(x, s, False))   # by the quotient: with both below 0 that is away from 0, and towards 0
    add(f'=CEILING.MATH({x},{s},{mode})', steps_(x, m, not (x < 0 and mode))); add(f'=FLOOR.MATH({x},{s},{mode})', steps_(x, m, bool(x < 0 and mode))); add(f'=CEILING.PRECISE({x},{-m})', steps_(x, m, True)); add(f'=ISO.CEILING({x},{m})', steps_(x, m, True)); add(f'=FLOOR.PRECISE({x},{-m})', steps_(x, m, False)); add(f'=CEILING.MATH({x})', float(math.ceil(x))); add(f'=FLOOR.MATH({x})', float(math.floor(x)))
# prices and other large numbers: 262260.71 rounded up to 2 digits was 262260.72, 10003.8 rounded down to a multiple of 0.1 was 10003.7
for t in range(240):
    d = random.choice([1, 2, 2, 2, 3]); v = random.choice([random.randint(10 ** 7, 10 ** 10), random.randint(10 ** 4, 10 ** 7)]); x = Dc(v).scaleb(-d); m = random.choice(['0.01', '0.05', '0.1', '0.15', '0.35']); y = (Dc(random.randint(10 ** 5, 3 * 10 ** 6)) * Dc(m)); e = random.choice([d, d, d - 1, -1, -2]); s = random.choice([1, 1, -1]); q_ = Dc(1).scaleb(-e)
    for f, how in [('ROUND', decimal.ROUND_HALF_UP), ('ROUNDUP', decimal.ROUND_UP), ('ROUNDDOWN', decimal.ROUND_DOWN), ('TRUNC', decimal.ROUND_DOWN)]: add(f'={f}({s * x},{e})', float((s * x).quantize(q_, how)))
    add(f'=CEILING({y},{m})', float(y)); add(f'=FLOOR({y},{m})', float(y)); add(f'=FLOOR.MATH({-y},{m})', float(-y))
for t in range(40): x = Dc(random.randint(10 ** 8, 10 ** 9) * 10 + 5).scaleb(-3); add(f'=ROUND({x},2)', float(x.quantize(Dc('0.01'), decimal.ROUND_HALF_UP)))
for f, w in [('ROUND(2.55,1.9)', 2.6), ('ROUND(1.5,400)', 1.5), ('ROUND(0,400)', 0), ('ROUND(1.5,-400)', 0), ('ROUNDDOWN(1E+300,2)', 1e300), ('ROUNDUP(12345,-2)', 12400)]: add('=' + f, w)
# matrices, in exact fractions
def det_(m): return m[0][0] if len(m) == 1 else sum((-1) ** j * m[0][j] * det_([r[:j] + r[j + 1:] for r in m[1:]]) for j in range(len(m)) if m[0][j]) or Fr(0)
def inv_(m):
    n = len(m); d = det_(m); mi = lambda i, j: det_([r[:j] + r[j + 1:] for k, r in enumerate(m) if k != i]) if n > 1 else Fr(1); return [[(-1) ** (i + j) * mi(j, i) / d for j in range(n)] for i in range(n)]
lit = lambda m: '{' + ';'.join(','.join(str(v) for v in r) for r in m) + '}'
for t in range(60):
    n = random.randint(1, 5); whole_ = t % 3 > 0; m = [[random.randint(-9, 9) if whole_ else num8(-9, 9, 2) for _ in range(n)] for _ in range(n)]; F_ = [[Fr(str(v)) for v in r] for r in m]
    if n > 1 and t % 6 == 1: k = random.randint(2, 4); m[-1] = [v * k for v in m[0]]; F_ = [[Fr(str(v)) for v in r] for r in m]   # no inverse
    d = det_(F_); add(f'=MDETERM({lit(m)})', float(d)); add(f'=MINVERSE({lit(m)})', NUMB if not d else M([[float(v) for v in r] for r in inv_(F_)]) if n > 1 else float(1 / d))
    k = random.randint(1, 4); h = [[random.randint(-9, 9) for _ in range(k)] for _ in range(n)]; w = [[float(sum(a * b for a, b in zip(r, q))) for q in zip(*h)] for r in F_]; add(f'=MMULT({lit(m)},{lit(h)})', M(w) if n * k > 1 else w[0][0])
    if d: add(f'=SUM(ABS(ROUND(MMULT(MINVERSE({lit(m)}),{lit(m)})-MUNIT({n}),6)))', 0)
for n in range(1, 5): add(f'=MUNIT({n})', M([[int(i == j) for j in range(n)] for i in range(n)]) if n > 1 else 1)
# number systems: the ten digits of a number below 0 are those of base^10 more
def show_(n, b): s = ''; n = n if n >= 0 else n + b ** 10; return '0' if not n else ''.join(reversed([('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ')[n // b ** i % b] for i in range(60) if b ** i <= n]))
B8 = {'BIN': (2, 512), 'OCT': (8, 2 ** 29), 'HEX': (16, 2 ** 39)}
for _ in range(25):
    for p, (b, h) in B8.items():
        n = random.choice([random.randint(-h, h - 1), random.randint(0, 40), -h, h - 1]); s = show_(n, b); add(f'={p}2DEC("{s.lower()}")', n); add(f'=DEC2{p}({n})', s)
        for q, (e, g) in B8.items():
            if q != p: add(f'={p}2{q}("{s}")', show_(n, e) if -g <= n < g else NUMB)
        k = random.randint(1, 10); n = random.randint(0, 300); s = show_(n, b); add(f'=DEC2{p}({n}.9,{k}.9)', s.rjust(k, '0') if len(s) <= k else NUMB)
    b = random.randint(2, 36); n = random.choice([random.randint(0, 2 ** 53 - 1), random.randint(0, 999)]); k = random.randint(0, 20); add(f'=BASE({n},{b},{k})', show_(n, b).rjust(k, '0')); add(f'=DECIMAL("{show_(n, b).lower()}",{b})', n)
    x, y = random.randint(0, 2 ** 48 - 1), random.randint(0, 2 ** random.randint(3, 48) - 1); add(f'=BITAND({x},{y})', x & y); add(f'=BITOR({x},{y})', x | y); add(f'=BITXOR({x},{y})', x ^ y); k = random.randint(-53, 53); sh = lambda v, s: v << s if s >= 0 else v >> -s
    for f, w in [(f'=BITLSHIFT({y},{k})', sh(y, k)), (f'=BITRSHIFT({y},{k})', sh(y, -k))]: add(f, w if w < 2 ** 48 else NUMB)
# Roman numerals: the largest sign or pair first; each form allows pairs further apart
R8 = dict(zip('MDCLXVI', [1000, 500, 100, 50, 10, 5, 1])); PAIRS = [['CM', 'CD', 'XC', 'XL', 'IX', 'IV'], ['LM', 'LD', 'VC', 'VL'], ['XM', 'XD', 'IC', 'IL'], ['VM', 'VD'], ['IM', 'ID']]
def roman_(n, form):
    t = sorted([(v, s) for s, v in R8.items()] + [(R8[p[1]] - R8[p[0]], p) for f in PAIRS[:form + 1] for p in f], reverse=True); o = ''
    for v, s in t:
        while n >= v: o += s; n -= v
    return o
for n in [1, 4, 9, 14, 45, 49, 95, 99, 444, 490, 495, 499, 949, 990, 995, 999, 1999, 3999] + random.sample(range(4000), 60):
    for f in range(5): add(f'=ROMAN({n},{f})', roman_(n, f))
    add(f'=ARABIC("{roman_(n, 0)}")', n); add(f'=ARABIC(ROMAN({n},4))', n)
for _ in range(40):
    x, y = num8(-4, 4), num8(-4, 4); E_ = lambda v: float(scipy.special.erf(v)); add(f'=ERF({x})', E_(x)); add(f'=ERF({x},{y})', math.erfc(x) - math.erfc(y) if min(x, y) > .5 else math.erfc(-y) - math.erfc(-x) if max(x, y) < -.5 else E_(y) - E_(x)); z = num8(-3, 26, 2); add(f'=ERFC({z})', float(scipy.special.erfc(z))); add(f'=ERFC.PRECISE({z})', float(scipy.special.erfc(z)))
for t in ['a b', 'http://contoso.example/Profit and Loss.xlsx', 'é€😀', "-_.~!*'()", '100% & more+=?#', '']: add(f'=ENCODEURL("{t}")', ''.join(ch if re.match(r'[A-Za-z0-9._~-]', ch) else ''.join('%%%02X' % b for b in ch.encode()) for ch in t))
# units, each from its definition, in exact fractions
lb, inch, gal, lbf = Fr('453.59237'), Fr('0.0254'), Fr('231') * Fr('0.0254') ** 3 * 1000, Fr('0.45359237') * Fr('9.80665'); ft = 12 * inch; ly = Fr(299792458) * Fr('365.25') * 86400
U8 = {'mass': {'g': 1, 'sg': lbf / ft * 1000, 'lbm': lb, 'ozm': lb / 16, 'grain': lb / 7000, 'cwt': 100 * lb, 'shweight': 100 * lb, 'uk_cwt': 112 * lb, 'lcwt': 112 * lb, 'hweight': 112 * lb, 'stone': 14 * lb, 'ton': 2000 * lb, 'uk_ton': 2240 * lb, 'LTON': 2240 * lb, 'brton': 2240 * lb, 'u': Fr('1.66053906892e-24'), 'kg': 1000, 'ug': Fr(1, 10 ** 6), 'mg': Fr(1, 1000)},
      'length': {'m': 1, 'mi': 5280 * ft, 'Nmi': 1852, 'in': inch, 'ft': ft, 'yd': 3 * ft, 'ang': Fr(1, 10 ** 10), 'ell': 45 * inch, 'ly': ly, 'parsec': Fr(648000 * 149597870700) / Fr(str(Dc('3.14159265358979323846264338327950288'))), 'Picapt': inch / 72, 'Pica': inch / 72, 'pica': inch / 6, 'survey_mi': 5280 * Fr(1200, 3937), 'km': 1000, 'cm': Fr(1, 100), 'mm': Fr(1, 1000), 'dam': 10, 'em': 10, 'um': Fr(1, 10 ** 6), 'nm': Fr(1, 10 ** 9)},
      'time': {'yr': Fr('365.25') * 86400, 'day': 86400, 'd': 86400, 'hr': 3600, 'mn': 60, 'min': 60, 'sec': 1, 's': 1, 'ms': Fr(1, 1000)}, 'pressure': {'Pa': 1, 'p': 1, 'atm': 101325, 'at': 101325, 'mmHg': Fr('133.322387415'), 'psi': lbf / inch ** 2, 'Torr': Fr(101325, 760), 'kPa': 1000, 'hPa': 100}, 'force': {'N': 1, 'dyn': Fr(1, 10 ** 5), 'dy': Fr(1, 10 ** 5), 'lbf': lbf, 'pond': Fr('0.00980665'), 'kN': 1000},
      'energy': {'J': 1, 'e': Fr(1, 10 ** 7), 'c': Fr('4.184'), 'cal': Fr('4.1868'), 'eV': Fr('1.602176634e-19'), 'ev': Fr('1.602176634e-19'), 'HPh': 550 * ft * lbf * 3600, 'hh': 550 * ft * lbf * 3600, 'Wh': 3600, 'wh': 3600, 'flb': ft * lbf, 'BTU': Fr('4.1868') * lb * 5 / 9, 'btu': Fr('4.1868') * lb * 5 / 9, 'kWh': 3600000, 'kcal': Fr(41868, 10)}, 'power': {'W': 1, 'w': 1, 'HP': 550 * ft * lbf, 'h': 550 * ft * lbf, 'PS': 75 * Fr('9.80665'), 'kW': 1000}, 'magnetism': {'T': 1, 'ga': Fr(1, 10 ** 4), 'mT': Fr(1, 1000)},
      'volume': {'l': 1, 'L': 1, 'lt': 1, 'ml': Fr(1, 1000), 'tsp': gal / 768, 'tspm': Fr(5, 1000), 'tbs': gal / 256, 'oz': gal / 128, 'cup': gal / 16, 'pt': gal / 8, 'us_pt': gal / 8, 'uk_pt': Fr('4.54609') / 8, 'qt': gal / 4, 'uk_qt': Fr('4.54609') / 4, 'gal': gal, 'uk_gal': Fr('4.54609'), 'barrel': 42 * gal, 'bushel': Fr('2150.42') * inch ** 3 * 1000, 'GRT': 100 * ft ** 3 * 1000, 'regton': 100 * ft ** 3 * 1000, 'MTON': 40 * ft ** 3 * 1000, 'cm3': Fr(1, 1000), 'mm^3': Fr(1, 10 ** 6)},
      'area': {'uk_acre': 43560 * ft ** 2, 'us_acre': 43560 * Fr(1200, 3937) ** 2, 'ar': 100, 'ha': 10000, 'Morgen': 2500, 'km2': 10 ** 6, 'cm^2': Fr(1, 10 ** 4)}, 'information': {'bit': 1, 'byte': 8, 'kbyte': 8000, 'kibyte': 8192, 'Mibit': 2 ** 20, 'Gibyte': 2 ** 33, 'Yibit': 2 ** 80}, 'speed': {'m/s': 1, 'm/sec': 1, 'm/h': Fr(1, 3600), 'm/hr': Fr(1, 3600), 'km/h': Fr(1000, 3600), 'mph': 5280 * ft / 3600, 'kn': Fr(1852, 3600), 'admkn': 6080 * ft / 3600}}
for u, f in list(U8['length'].items()):
    if u in ('m', 'mi', 'Nmi', 'in', 'ft', 'yd', 'ang', 'ly', 'Picapt', 'Pica'):
        for mark in ('', '^'): U8['area'][u + mark + '2'] = Fr(f) ** 2; U8['volume'][u + mark + '3'] = Fr(f) ** 3 * 1000
for kind, us in U8.items():
    first = next(iter(us)); L_ = list(us)
    for u, f in us.items():
        v = random.choice([1, 2.5, 1000, .37]); g = random.choice(L_); add(f'=CONVERT(1,"{u}","{first}")', float(Fr(f) / Fr(us[first]))); add(f'=CONVERT({v},"{u}","{g}")', float(Fr(str(v)) * Fr(f) / Fr(us[g])))
T8 = {'C': (Fr(1), Fr('273.15')), 'cel': (Fr(1), Fr('273.15')), 'F': (Fr(5, 9), Fr('459.67') * 5 / 9), 'fah': (Fr(5, 9), Fr('459.67') * 5 / 9), 'K': (Fr(1), 0), 'kel': (Fr(1), 0), 'mK': (Fr(1, 1000), 0), 'Rank': (Fr(5, 9), 0), 'Reau': (Fr(5, 4), Fr('273.15'))}
for a_, b_ in itertools.product(T8, T8):
    v = random.choice([68, -40, 0, 37.5, 451]); k = Fr(str(v)) * T8[a_][0] + T8[a_][1]; add(f'=CONVERT({v},"{a_}","{b_}")', float((k - T8[b_][1]) / T8[b_][0]))
X8, Y8 = [2, 3, 9, 1, 8, 7, 5], [6, 5, 11, 7, 5, 4, 4]
for f, w in [('SUMX2MY2(A1:A7,B1:B7)', -55), ('SUMXMY2(A1:A7,B1:B7)', 79), ('SUMX2PY2(A1:A7,B1:B7)', 521), ('SUMXMY2(A1:A7,B1:B6)', NA), ('SUMX2MY2(A1:A7,D1:D7)', 0), ('SUMXMY2(A1:A2,E1:E2)', DIV)]: add('=' + f, w, {**col(0, X8), **col(1, Y8), 'E1': 1, 'E2': '=1/0'})
for f, d, w in [('SECH(45)', 22, 5.73e-20), ('SECH(30)', 15, 1.87e-13), ('SEC(45)', 5, 1.90359), ('SEC(30)', 5, 6.48292), ('CSC(15)', 3, 1.538), ('CSCH(1.5)', 4, .4696), ('COT(30)', 3, -.156), ('COT(45)', 3, .617), ('COTH(2)', 3, 1.037), ('ASINH(-2.5)', 9, -1.647231146), ('ASINH(10)', 8, 2.99822295), ('ACOSH(10)', 7, 2.9932228), ('ACOT(2)', 4, .4636), ('ACOTH(6)', 3, .168), ('COSH(4)', 6, 27.308233), ('COSH(EXP(1))', 7, 7.6101251), ('ATANH(0.76159416)', 8, 1.00000001), ('ATANH(-0.1)', 9, -.100335348), ('ERF(0.745)', 8, .70792892), ('ERF(1)', 8, .84270079),
                ('CONVERT(1,"lbm","kg")', 7, .4535924), ('CONVERT(CONVERT(100,"ft","m"),"ft","m")', 6, 9.290304), ('CONVERT(6,"C","F")', 1, 42.8), ('CONVERT(6,"tsp","tbs")', 0, 2), ('CONVERT(6,"mi","km")', 6, 9.656064), ('CONVERT(6,"km","mi")', 9, 3.728227153), ('CONVERT(6,"in","ft")', 1, .5), ('CONVERT(6,"cm","in")', 9, 2.362204724)]: add('=' + rd(f, d), w)
# MS shows 22.71741274 for 6 gallons in litres; a US gallon is 231 cubic inches, which gives 22.712470704
for f, w in [('CONVERT(6,"gal","l")', 22.712470704), ('CONVERT(68,"F","C")', 20), ('CONVERT(2.5,"ft","sec")', NA), ('CONVERT(1,"M","m")', NA), ('CONVERT(1,"Kg","g")', NA), ('CONVERT(1,"kig","g")', NA), ('CONVERT(1,"klbm","g")', NA), ('CONVERT(1,"","g")', NA), ('CONVERT("x","g","kg")', VALU), ('CONVERT(1,2,"g")', VALU), ('CONVERT(,"g","kg")', 0), ('CONVERT({1;2},"km","m")', M([[1000], [2000]])), ('CONVERT(1,"ft3","in3")', 1728), ('CONVERT(1,"constructor","g")', NA), ('CONVERT(TRUE,"km","m")', 1000),
             ('CEILING(2.5,1)', 3), ('CEILING(-2.5,-2)', -4), ('CEILING(-2.5,2)', -2), ('CEILING(1.5,0.1)', 1.5), ('CEILING(0.234,0.01)', .24), ('CEILING(2.5,-2)', NUMB), ('CEILING(5,0)', 0), ('CEILING.MATH(24.3,5)', 25), ('CEILING.MATH(6.7)', 7), ('CEILING.MATH(-8.1,2)', -8), ('CEILING.MATH(-5.5,2,-1)', -6), ('CEILING.MATH(5,0)', 0), ('FLOOR(3.7,2)', 2), ('FLOOR(-2.5,-2)', -2), ('FLOOR(2.5,-2)', NUMB), ('FLOOR(1.58,0.1)', 1.5), ('FLOOR(0.234,0.01)', .23), ('FLOOR(5,0)', DIV), ('FLOOR.MATH(24.3,5)', 20), ('FLOOR.MATH(6.7)', 6), ('FLOOR.MATH(-8.1,2)', -10), ('FLOOR.MATH(-5.5,2,-1)', -4), ('FLOOR.MATH(5,0)', 0),
             ('CEILING.PRECISE(4.3)', 5), ('CEILING.PRECISE(-4.3)', -4), ('CEILING.PRECISE(4.3,2)', 6), ('CEILING.PRECISE(4.3,-2)', 6), ('CEILING.PRECISE(-4.3,2)', -4), ('CEILING.PRECISE(-4.3,-2)', -4), ('CEILING.PRECISE(4,0)', 0), ('FLOOR.PRECISE(-3.2,-1)', -4), ('FLOOR.PRECISE(3.2,1)', 3), ('FLOOR.PRECISE(-3.2,1)', -4), ('FLOOR.PRECISE(3.2,-1)', 3), ('CEILING("x",1)', VALU), ('CEILING(33000000000000004,1)', 33000000000000004),
             ('COMBIN(8,2)', 28), ('COMBIN(-1,0)', NUMB), ('COMBIN(5,-1)', NUMB), ('COMBIN(1029,514)', float(math.comb(1029, 514))), ('COMBIN(1030,515)', NUMB), ('COMBIN(2000,1000)', NUMB), ('COMBIN(1E+300,1E+299)', NUMB), ('COMBIN("x",1)', VALU), ('COMBINA(4,3)', 20), ('COMBINA(10,3)', 220), ('PERMUT(25,6)', 127512000), ('PERMUT(-12,3)', NUMB), ('PERMUT("sw",12)', VALU), ('PERMUT(5,-1)', NUMB), ('PERMUT(500,400)', NUMB), ('PERMUTATIONA(-1,2)', NUMB), ('PERMUTATIONA(1E+10,99)', NUMB), ('FACTDOUBLE(6)', 48), ('FACTDOUBLE(7)', 105), ('FACTDOUBLE(-1)', NUMB), ('FACTDOUBLE(301)', NUMB), ('FACTDOUBLE("x")', VALU), ('MULTINOMIAL(2,3,4)', 1260), ('MULTINOMIAL(1,-1)', NUMB), ('MULTINOMIAL(999,999)', NUMB), ('MULTINOMIAL("x")', VALU), ('MULTINOMIAL(2.9,3.9)', 10), ('SERIESSUM(2,0,1,{1,"x"})', VALU), ('SERIESSUM(0,-1,1,{1,2})', NUMB), ('SERIESSUM({1;2},0,1,{1,1,1})', M([[3], [7]])),
             ('SINH(1000)', NUMB), ('ACOSH(0.9)', NUMB), ('ATANH(1)', NUMB), ('ATANH(-1)', NUMB), ('ACOTH(1)', NUMB), ('ACOTH(-0.5)', NUMB), ('SEC(134217728)', NUMB), ('SECH(-134217728)', NUMB), ('SECH(100000)', 0), ('CSC(0)', DIV), ('COT(0)', DIV), ('CSCH(0)', DIV), ('COTH(0)', DIV), ('ACOT(0)', math.pi / 2), ('SQRTPI(-1)', NUMB), ('SINH("x")', VALU), ('SINH({0;1})', M([[0], [math.sinh(1)]])),
             ('MMULT({1,2},{1,2})', VALU), ('MMULT(A1:B2,{1;1})', VALU), ('MDETERM({1,2,3;4,5,6;7,8,9})', 0), ('MINVERSE({1,2,3;4,5,6;7,8,9})', NUMB), ('MDETERM({1,2;2,4})', 0), ('MDETERM({0.1,0.2;0.3,0.6})', 0), ('MINVERSE({0.1,0.2;0.3,0.6})', NUMB), ('MDETERM({1,2,3})', VALU), ('MINVERSE({1,"x";2,3})', VALU), ('MDETERM({1E-20,0;0,1E+20})', 1), ('MINVERSE({1E-20,0;0,1})', M([[1e20, 0], [0, 1]])), ('MDETERM({0,1;1,0})', -1), ('MUNIT(0)', VALU), ('MUNIT(-2)', VALU), ('MUNIT(2.9)', M([[1, 0], [0, 1]])), ('MUNIT(1000)', NUMB), ('SUM(MMULT({1,2;3,4},{1;1}))', 10), ('MMULT(TRANSPOSE({1;2}),{3;4})', 11),
             ('BIN2DEC(1100100)', 100), ('BIN2DEC(1111111111)', -1), ('BIN2DEC(2)', NUMB), ('BIN2DEC("00000000001")', NUMB), ('BIN2DEC(-1)', NUMB), ('BIN2DEC(1.5)', NUMB), ('BIN2DEC(TRUE)', VALU), ('BIN2DEC("")', 0), ('DEC2BIN(9,4)', '1001'), ('DEC2BIN(-100)', '1110011100'), ('DEC2BIN(512)', NUMB), ('DEC2BIN(-513)', NUMB), ('DEC2BIN(9,3)', NUMB), ('DEC2BIN(9,0)', NUMB), ('DEC2BIN(9,-4)', NUMB), ('DEC2BIN(9,11)', NUMB), ('DEC2BIN(9,"x")', VALU), ('DEC2BIN("x")', VALU), ('DEC2BIN(-100,3)', '1110011100'), ('HEX2DEC("A5")', 165), ('HEX2DEC("FFFFFFFF5B")', -165), ('HEX2DEC("3DA408B9")', 1034160313), ('HEX2DEC("0xA")', NUMB), ('HEX2BIN("F",8)', '00001111'), ('HEX2BIN("B7")', '10110111'), ('HEX2BIN("FFFFFFFFFF")', '1111111111'), ('HEX2BIN("200")', NUMB), ('DEC2BIN({1;2;3})', M([['1'], ['10'], ['11']])),
             ('BASE(7,2)', '111'), ('BASE(100,16)', '64'), ('BASE(15,2,10)', '0000001111'), ('BASE(16,2,8)', '00010000'), ('BASE(-1,2)', NUMB), ('BASE(9007199254740992,2)', NUMB), ('BASE(7,1)', NUMB), ('BASE(7,37)', NUMB), ('BASE(7,2,256)', NUMB), ('BASE(7,2,-1)', NUMB), ('BASE("x",2)', VALU), ('BASE(7.9,2.9)', '111'), ('DECIMAL("FF",16)', 255), ('DECIMAL(111,2)', 7), ('DECIMAL("zap",36)', 45745), ('DECIMAL("12",2)', NUMB), ('DECIMAL("1",1)', NUMB), ('DECIMAL("-1",10)', NUMB), ('DECIMAL(1234567890123456,10)', 1234567890123456), ('BITAND(1,5)', 1), ('BITAND(13,25)', 9), ('BITOR(23,10)', 31), ('BITXOR(5,3)', 6), ('BITLSHIFT(4,2)', 16), ('BITRSHIFT(13,2)', 3), ('BITLSHIFT(1,48)', NUMB), ('BITLSHIFT(1,54)', NUMB), ('BITRSHIFT(1,-54)', NUMB), ('BITAND(-1,1)', NUMB), ('BITAND(1.5,1)', NUMB), ('BITAND(281474976710656,1)', NUMB), ('BITAND("x",1)', VALU),
             ('ROMAN(499,TRUE)', 'CDXCIX'), ('ROMAN(499,FALSE)', 'ID'), ('ROMAN(0)', ''), ('ROMAN(4000)', VALU), ('ROMAN(-1)', VALU), ('ROMAN(5,5)', VALU), ('ARABIC("LVII")', 57), ('ARABIC("mcmxii")', 1912), ('ARABIC("MXMV")', 1995), ('ARABIC("-MXMV")', -1995), ('ARABIC(" MXMV ")', 1995), ('ARABIC("")', 0), ('ARABIC("ABC")', VALU), ('ARABIC(12)', VALU), ('ARABIC("-")', VALU), (f'ARABIC("{"M" * 255}")', 255000), (f'ARABIC("{"M" * 256}")', VALU),
             ('ERF("x")', VALU), ('ERF(1,"x")', VALU), ('ERF(0)', 0), ('ERF(1,1)', 0), ('ERF(1E+200)', 1), ('ERFC(1E+200)', 0), ('ERF.PRECISE(-1)', math.erf(-1)), ('MAP({1,2},LAMBDA(k,DEC2BIN(k)))', M([['1', '10']])), ('BYROW({1,2;3,4},LAMBDA(r,MULTINOMIAL(r)))', M([[3], [35]]))]: add('=' + f, w, {'A1': 1, 'B2': 2})
# ---- 1.6.5, item 8, second half: lists with headings asked like a database, and what a cell, a sheet and the workbook are ----
# Rules: Microsoft's pages on DSUM, DGET, DCOUNT, DAVERAGE, AREAS, SHEET, SHEETS, CELL and INFO, and "Filter by using advanced criteria" (a text is met by what begins with it). Worked out
# here with sets of records, statistics and exact fractions. Not on those pages: a condition under a heading that is not there is #VALUE!; "<>" with a text means the whole text.
REFE, NAME = err("#REF!"), err("#NAME?")
TREE = ['Tree Height Age Yield Profit', 'Apple 18 20 14 105', 'Pear 12 12 10 96', 'Cherry 13 14 9 105', 'Apple 14 15 10 75', 'Pear 9 8 8 77', 'Apple 8 9 6 45']
def table(rows, c0=0, r0=1): return {f'{"ABCDEFGHIJKLMNOPQRSTUVWXYZ"[c0 + j]}{r0 + i}': v for i, r in enumerate(rows) for j, v in enumerate(r) if v is not None}
tree = {**table([[int(x) if x.isdigit() else x for x in l.split()] for l in TREE], 0, 5), 'A1': 'Tree', 'B1': 'Height', 'C1': 'Age', 'D1': 'Yield', 'E1': 'Profit', 'F1': 'Height', 'A2': '="=Apple"', 'B2': '>10', 'F2': '<16', 'A3': '="=Pear"'}
for f, w in [('DSUM(A5:E11,"Profit",A1:A2)', 225), ('DSUM(A5:E11,"Profit",A1:F3)', 248), ('DGET(A5:E11,"Yield",A1:A3)', NUMB), ('DAVERAGE(A5:E11,"Yield",A1:B2)', 12), ('DAVERAGE(A5:E11,3,A5:E11)', 13), ('DGET(A5:E11,"Yield",A1:F2)', 10), ('DCOUNT(A5:E11,"Age",A1:F2)', 1), ('DCOUNTA(A5:E11,"Profit",A1:F2)', 1), ('DMAX(A5:E11,"Profit",A1:A3)', 105), ('DMIN(A5:E11,"Profit",A1:B2)', 75), ('DPRODUCT(A5:E11,"Yield",A1:F3)', 800), ('DSTDEV(A5:E11,"Yield",A1:A3)', statistics.stdev([14, 10, 10, 8, 6])), ('DSTDEVP(A5:E11,"Yield",A1:A3)', statistics.pstdev([14, 10, 10, 8, 6])), ('DVAR(A5:E11,"Yield",A1:A3)', 8.8), ('DVARP(A5:E11,"Yield",A1:A3)', 7.04),
             ('DSUM(A5:E11,"profit",A1:A2)', 225), ('DSUM(A5:E11,5.9,A1:A2)', 225), ('DSUM(A5:E11,"Prof",A1:A2)', VALU), ('DSUM(A5:E11,0,A1:A2)', VALU), ('DSUM(A5:E11,6,A1:A2)', VALU), ('DSUM(A5:E11,,A1:A2)', VALU), ('DSUM(A5:E11,"Profit",A1:A1)', VALU), ('DSUM(A5:E5,"Profit",A1:A2)', VALU), ('DSUM(A5:E11,"Profit")', VALU), ('DSUM(5,"Profit",A1:A2)', VALU), ('DSUM(A5:E11,1/0,A1:A2)', DIV), ('DCOUNT(A5:E11,,A1:A2)', 3), ('DCOUNTA(A5:E11,,A1:A3)', 5), ('DSUM(A5:E11,"Profit",A1:A4)', 503), ('DSUM(A5:E11,"Profit",B1:B3)', 503), ('DSUM(A5:E11,{"Profit","Yield"},A1:A2)', M([[225, 30]]))]: add('=' + f, w, tree)
def ask(f, w, heads, *conds): add('=' + f, w, {**tree, **table([heads] + [list(c) for c in conds], 7)})
apple = 'DSUM(A5:E11,"Profit",H1:H2)'
for c, w in [('App', 225), ('app', 225), ('APPLE', 225), ('e', 0), ('?pp', 225), ('*r', 96 + 105 + 77), ('="=*r"', 96 + 77), ('="=App"', 0), ('="=app*"', 225), ('<>Apple', 278), ('<>App', 503), ('<>*e*', 0), ('>Apple', 278), ('<=Cherry', 330), ('="<"&"C"', 225), ('~App', 0), ('=""', 503), ('=TRUE', 0), ('=1/0', DIV), ('="="', 0), ('<>', 503)]: ask(apple, w, ['Tree'], [c])
for c, w in [(10, 171), ('10', 171), ('="=10"', 171), ('<>10', 332), ('>=10', 105 + 96 + 75), ('>1,0', 0), ('>1000%', 105), ('<$9.50', 105 + 77 + 45), ('1', 0), ('=5+5', 171)]: ask(apple, w, ['Yield'], [c])
ask('DSUM(A5:E11,"Profit",H1:I2)', 96 + 105, ['Height', 'height'], ['>9', '<14'])
ask('DSUM(A5:E11,"Profit",H1:I3)', 225 + 96, ['Tree', 'Height'], ['Apple', None], ['Pear', '>10']); ask(apple, VALU, ['Heigth'], ['>5']); ask(apple, VALU, ['Heigth'], ['="=5"']); ask(apple, 503, ['Heigth'], [None]); ask(apple, 503, ['Any'], [True]); ask(apple, 0, ['Any'], [False])
# a formula as condition, for the first record; references without $ move with the records
for c, w in [('=E6>AVERAGE($E$6:$E$11)', 105 + 96 + 105), ('=E6>AVERAGE(E$6:E$11)', 105 + 96 + 105), ('=EXACT(A6,"Apple")', 225), ('=B6>C6', 77), ('=B6*2>C6+D6', 503), ('=AND(B6>10,OR(A6="Pear",A6="Cherry"))', 201), ('=$E$6>100', 503), ('=E7>E6', 96 + 75), ('=SUM(D$6:D6)>40', 75 + 77 + 45), ('=1/(D6-10)>0', 105), ('=ROW()>0', 503), ('=IF(D6>9,"",1)', 503), ('=A6="pear"', 173), ('=COUNTIF($A$6:$A$11,A6)=2', 173), ('=LET(x,D6,x>9)', 276), ('=MAX(B6:D6)=C6', 105 + 96 + 105 + 75 + 45), ('=D6-14', 398)]: ask(apple, w, ['Calculated'], [c])
ask('DSUM(A5:E11,"Profit",H1:I3)', 105 + 96 + 77, ['Calculated', 'Tree'], ['=E6>100', 'Apple'], [None, 'Pear'])
# made-up lists with empty cells, texts among numbers and errors, against sets of records
STOCK = ['Bolt', 'Bolt M8', 'Nut', 'Nail', 'Screw', 'bolt']
def rounds():
    rows = [[random.choice(STOCK), random.choice([None, 'n/a', *range(1, 30)]) if random.random() < .5 else random.randint(1, 30), random.choice([.25, .5, 1.75, 3, 4.5, 12]), random.randint(45000, 46000)] for _ in range(random.randint(3, 14))]
    CT = [('="=Bolt"', lambda v: v.lower() == 'bolt'), ('Bolt', lambda v: v.lower().startswith('bolt')), ('N', lambda v: v[0] == 'N'), ('<>Nut', lambda v: v != 'Nut'), ('="=*t"', lambda v: v.lower()[-1] == 't')]
    def cn(lo, hi):
        k = random.randint(lo, hi); o = random.choice(['>', '<', '>=', '<=', '<>', '']); isn = lambda v: isinstance(v, (int, float))
        t = {'>': lambda v: isn(v) and v > k, '<': lambda v: isn(v) and v < k, '>=': lambda v: isn(v) and v >= k, '<=': lambda v: isn(v) and v <= k, '<>': lambda v: not isn(v) or v != k, '': lambda v: isn(v) and v == k}[o]
        d = EPOCH + datetime.timedelta(days=k); return (o + (f'{d.month}/{d.day}/{d.year}' if random.random() < .5 else d.isoformat()) if lo > 40000 and o else o + str(k) if o else k), t
    conds = []
    for _ in range(random.choice([1, 1, 2, 3])): conds.append([random.choice(CT) if random.random() < .5 else None, cn(1, 30) if random.random() < .5 else None, cn(1, 12) if random.random() < .3 else None, cn(45000, 46000) if random.random() < .4 else None])
    hit = [r for r in rows if any(all(c is None or c[1](v) for c, v in zip(l, r)) for l in conds)]
    cells = {**table([['Item', 'Count', 'Price', 'Date']] + rows, 0, 8), **table([['Item', 'Count', 'Price', 'Date']] + [[c and c[0] for c in l] for l in conds])}
    fld = random.randint(1, 3); v = [r[fld] for r in hit]; n = [x for x in v if isinstance(x, (int, float))]; F_ = [Fr(x) for x in n]; mu = sum(F_) / len(F_) if F_ else 0; sq = sum((x - mu) ** 2 for x in F_)
    where = f'A8:D{8 + len(rows)},{fld + 1 if random.random() < .5 else chr(34) + ["Item", "Count", "Price", "Date"][fld] + chr(34)},A1:D{1 + len(conds)}'
    for name, w in [('DSUM', float(sum(F_))), ('DAVERAGE', float(mu) if n else DIV), ('DCOUNT', len(n)), ('DCOUNTA', len([x for x in v if x is not None])), ('DMAX', max(n) if n else 0), ('DMIN', min(n) if n else 0), ('DPRODUCT', float(math.prod(F_)) if n else 0), ('DVAR', float(sq / (len(n) - 1)) if len(n) > 1 else DIV), ('DVARP', float(sq / len(n)) if n else DIV), ('DSTDEV', math.sqrt(sq / (len(n) - 1)) if len(n) > 1 else DIV), ('DSTDEVP', math.sqrt(sq / len(n)) if n else DIV), ('DGET', VALU if not v else NUMB if len(v) > 1 else v[0])]:
        if name == 'DGET' and len(v) == 1 and v[0] is None: continue
        add(f'={name}({where})', w, cells)
    add(f'=DCOUNT(A8:D{8 + len(rows)},,A1:D{1 + len(conds)})', len(hit), cells)
for _ in range(70): rounds()
E3 = {**table([['K', 'V'], ['a', 1], ['b', '=1/0'], ['a', 3], [None, 5]], 0, 5), 'A1': 'K', 'A2': 'a', 'B1': 'K', 'B2': '="="', 'C1': 'V', 'C2': '<9'}
for f, w in [('DSUM(A5:B9,2,A1:A2)', 4), ('DSUM(A5:B9,2,A1:A3)', DIV), ('DCOUNT(A5:B9,2,A1:A3)', 3), ('DCOUNTA(A5:B9,2,A1:A3)', 4), ('DSUM(A5:B9,2,B1:B2)', 5), ('DSUM(A5:B9,2,C1:C2)', 9), ('DMAX(A5:B9,2,A1:A3)', DIV), ('DCOUNT(A:B,"V",A1:A2)', VALU), ('DGET(A5:B9,2,B1:B2)', 5)]: add('=' + f, w, E3)
# conditions with a date, a percentage or money in them, also in COUNTIF and its like
W8 = {**table([[d] for d in (45200, 45292, 45292.75, 45400, '1/1/2024', 'n/a')]), **table([[x] for x in (.05, .1, .5, '10%', 1000, 1500)], 1), 'C1': '1/1/2024', 'C2': '=A2'}
for f, w in [('COUNTIF(A1:A6,">1/1/2024")', 2), ('COUNTIF(A1:A6,">=2024-01-01")', 3), ('COUNTIF(A1:A6,"1/1/2024")', 2), ('COUNTIF(A1:A6,"<>1/1/2024")', 4), ('COUNTIF(A1:A6,"<Jan 1, 2024")', 1), ('COUNTIF(A1:A6,">1/1/2024 12:00")', 2), ('COUNTIF(A1:A6,">"&A2)', 2), ('COUNTIF(B1:B6,">5%")', 4), ('COUNTIF(B1:B6,"10%")', 2), ('COUNTIF(B1:B6,">=1,000")', 2), ('COUNTIF(B1:B6,">$1,000.50")', 1), ('COUNTIF(B1:B6,"<-5%")', 0), ('SUMIF(A1:A6,">=1/1/2024",A1:A6)', 45292 + 45292.75 + 45400), ('SUMIFS(B1:B6,A1:A6,">=1/1/2024",A1:A6,"<4/18/2024")', .6), ('AVERAGEIF(A1:A6,"<2024-01-01")', 45200), ('MAXIFS(A1:A6,A1:A6,"<4/18/2024")', 45292.75), ('COUNTIFS(A1:A6,">30-Dec-2023",B1:B6,"<20%")', 1), ('SUMPRODUCT(COUNTIF(A1:A6,C1:C1))', 2), ('COUNTIF(A1:A6,">2/30/2024")', 1), ('COUNTIF(A1:A6,">n")', 1)]: add('=' + f, w, W8)
for f, w in [('AREAS(B2:D4)', 1), ('AREAS((B2:D4,E5,F6:I9))', 3), ('AREAS((A1,(B1,C1)))', 3), ('AREAS(5)', VALU), ('AREAS("A1")', VALU), ('AREAS(INDIRECT("A1:B2"))', 1), ('SUM((A1:A2,B1),A1)', 10), ('SUM((A1:A2,A1:A2))', 12), ('AVERAGE((A1,B1:B2))', 3), ('COUNT((A1:A3,B1:B3))', 4), ('MAX((A1:A2,B1:B2))', 5), ('SUM((1,2))', VALU), ('(A1,B1)', VALU), ('ISREF(A1)', True), ('ISREF(A1:B9)', True), ('ISREF((A1,B1))', True), ('ISREF("A1")', False), ('ISREF(A1+0)', False), ('ISREF(INDIRECT("A1"))', True), ('ISREF(INDIRECT("nothing"))', False), ('ISREF(OFFSET(A1,1,1))', True), ('ISREF(INDEX(A1:B2,1,1))', True), ('ISREF(1/0)', False), ('ISREF(#REF!)', False), ('ISREF(NOSUCHNAME)', False), ('ISREF({1,2})', False),
             ('SHEET()', 1), ('SHEET(A1)', 1), ('SHEET("Sheet1")', 1), ('SHEET("sheet1")', 1), ('SHEET("Stuff")', NA), ('SHEET(#REF!)', REFE), ('SHEET(Stuff!A1)', REFE), ('SHEET(Hi_Temps)', NAME), ('SHEETS()', 1), ('SHEETS(A1:B3)', 1), ('SHEETS(#REF!)', REFE), ('SHEETS(5)', VALU),
             ('CELL("address",B3)', '$B$3'), ('CELL("ADDRESS",B3:D9)', '$B$3'), ('CELL("row",B3:D9)', 3), ('CELL("col",B3:D9)', 2), ('CELL("contents",A2)', 4), ('CELL("contents",D9)', 0), ('CELL("contents",C1)', DIV), ('CELL("type",A2)', 'v'), ('CELL("type",A3)', 'l'), ('CELL("type",D9)', 'b'), ('CELL("type",C1)', 'v'), ('IF(CELL("type",A2)="v",A2*2,0)', 8), ('CELL("color",A1)', 0), ('CELL("parentheses",A1)', 0), ('CELL("format",A1)', 'G'), ('CELL("protect",A1)', 1), ('CELL("prefix",A2)', ''), ('CELL("prefix",A3)', "'"), ('CELL("filename",A1)', ''), ('CELL("height",A1)', VALU), ('CELL("row","A1")', VALU), ('CELL({"row","col"},B3)', M([[3, 2]])), ('INFO("numfile")', 1), ('INFO("RECALC")', 'Automatic'), ('INFO("origin")', '$A:$A$1'), ('INFO("memused")', NA), ('INFO("memavail")', NA), ('INFO("totmem")', NA), ('INFO("weather")', VALU), ('VALUE(INFO("release"))>=12', True)]: add('=' + f, w, {'A1': 2, 'A2': 4, 'A3': 'x', 'B1': 2, 'B2': 5, 'C1': '=1/0'})
os.makedirs(os.path.dirname(os.path.abspath(__file__)), exist_ok=True)
json.dump(cases, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'spreng_ref.json'), 'w'))
print(len(cases), 'cases')
