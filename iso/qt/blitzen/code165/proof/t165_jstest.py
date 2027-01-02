import re
s = open('iso/sys/apps/mksettings.py', encoding='utf-8').read(); a = s.index('def jstest('); b = re.search(r'\n(?=\S)', s[a:]).start()
def die(m): raise SystemExit('died: ' + m)
g = {'re': re, 'die': die}; exec(s[a:a + b], g)
assert g['jstest']('txtOk(v)', 'TXT', 'hello') is True and g['jstest']('txtOk(v)', 'TXT', 'data:x') is False
