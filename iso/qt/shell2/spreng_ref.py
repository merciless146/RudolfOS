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
os.makedirs(os.path.dirname(os.path.abspath(__file__)), exist_ok=True)
json.dump(cases, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'spreng_ref.json'), 'w'))
print(len(cases), 'cases')
