import json, sys
try: d = json.load(open(sys.argv[1]))
except Exception as x: print('no result', sys.argv[1], x); sys.exit()
print('##', sys.argv[1], d['ua'][-30:])
print(' final:', [(p['i'], p['id'][:44], p['mapping'], p['nb'], p['pressed']) for p in (d['final'] or [])])
print(' seen:', {k[:60]: (v['first']['mapping'], v['pressedEver'], v['axisMax']) for k, v in d['seen'].items()})
print(' log:', [(l[0], l[1], l[2], l[3][:44]) for l in d['log']])
