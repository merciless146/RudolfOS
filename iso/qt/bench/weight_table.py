#!/usr/bin/env python3
# The weight benchmark's numbers as one table (docs/weight-benchmark.md), from the JSON each job uploads.
#   python3 weight_table.py DIR [DIR...]        every *.json under those directories (a subdirectory per system)
import json, os, sys

ORDER = ['rudolf-chromium', 'rudolf-native', 'rudolf-lite', 'antix', 'mint-xfce', 'mint-cinnamon', 'zorin-core',
         'zorin-lite', 'lubuntu', 'xubuntu', 'ubuntu']
COLS = [('System', 34), ('ISO MB', 8), ('compressed', 11), ('unpacked', 9), ('used MB', 8), ('no cache', 9),
        ('idle CPU %', 10), ('guest CPU %', 11), ('accel', 6)]


def rows(dirs):
    out = []
    for d in dirs:
        for root, _, files in os.walk(d):
            for f in sorted(files):
                if not f.endswith('.json'):
                    continue
                j = json.load(open(os.path.join(root, f)))
                s = j.get('sizes', {}) or {}; idle = j.get('idle', {}) or {}
                # a kernel without virtio-balloon statistics: the run reads /proc/meminfo over the serial console
                # instead, and the table says so with a star rather than hiding the figure or mixing the two
                other = idle.get('state') != 'ok' and (j.get('idle_serial') or {}).get('state', '').startswith('ok')
                if other:
                    idle = j['idle_serial']
                out.append({'file': f, 'label': j.get('label', f), 'version': j.get('version') or s.get('version') or '',
                            'iso_mb': s.get('image_mb'), 'compressed': s.get('system_image_compressed_mb'),
                            'unpacked': s.get('system_image_unpacked_mb'),
                            'used': idle.get('used_mb'), 'nocache': idle.get('used_without_cache_mb'),
                            'cpu': idle.get('cpu_percent'),
                            'guest_cpu': idle.get('cpu_guest_percent'),   # the guest's own /proc/stat, where it answers
                            'other_method': idle.get('state', '').startswith('ok, other method'),
                            'state': idle.get('state'), 'accel': (j.get('accel') or '').split(',')[0],
                            'settled': j.get('desktop_settled'), 'boot': j.get('boot_seconds')})

    def key(r):
        for i, n in enumerate(ORDER):
            if r['file'].startswith(n):
                return (i, r['file'])
        return (len(ORDER), r['file'])
    return sorted(out, key=key)


def cell(v):
    return 'not measured' if v is None else (f'{v:.0f}' if isinstance(v, float) else str(v))


def main():
    rs = rows(sys.argv[1:] or ['.'])
    print('| ' + ' | '.join(c for c, _ in COLS) + ' |')
    print('|' + '|'.join('-' * (w + 2) for _, w in COLS) + '|')
    for r in rs:
        star = ' *' if r['other_method'] else ''
        print('| ' + ' | '.join([r['label'], cell(r['iso_mb']), cell(r['compressed']), cell(r['unpacked']),
                                 cell(r['used']) + star, cell(r['nocache']) + star, cell(r['cpu']),
                                 cell(r['guest_cpu']), cell(r['accel'])]) + ' |')
    print()
    if any(r['other_method'] for r in rs):
        print('\\* measured from /proc/meminfo over the serial console, not from the balloon (no virtio-balloon '
              'statistics in that kernel)')
    if any(r['guest_cpu'] is not None for r in rs):
        print('guest CPU %: the guest\'s own /proc/stat over the same window, all its vCPUs, on the same scale as '
              'idle CPU % (of one vCPU); a live ISO has no console this harness can read it through')
    bad = [r for r in rs if r['state'] and r['state'] != 'ok' and not r['other_method']]
    if bad:
        print('Not measurable this way (no balloon statistics in 3 minutes): ' + ', '.join(r['label'] for r in bad))
    nosettle = [r['label'] for r in rs if r['settled'] is False]
    if nosettle:
        print('No desktop (the screen never settled, or the guest never said it was up): ' + ', '.join(nosettle))
    tcg = [r['label'] for r in rs if r['accel'] and r['accel'] != 'kvm']
    if tcg:
        print(f'Measured without KVM (TCG): {len(tcg)} of {len(rs)} ({", ".join(tcg)}). The memory numbers do not '
              f'depend on the accelerator; the boot times do.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
