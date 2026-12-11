#!/usr/bin/env python3
# Why does Rudolf OS's desktop keep asking for frames at idle? (docs/weight-benchmark.md, "The idle CPU")
#
# This is a probe, not the benchmark: weight_q.py is imported and its machine is built exactly as it builds it (the
# same QEMU line, the same release files, the same five minutes idle), and nothing weight_q.py measures is changed or
# written. What it adds is the question the benchmark's own figure cannot answer: which process, which interrupt and
# which part of the desktop's page carry the idle CPU.
#
#   python3 frames_probe.py REL-DIR [--out DIR] [--idle 300] [--engine chromium]
#
# It writes frames-probe.json (and prints it): the guest's /proc/stat over one window, every process's own CPU time
# over the same window, the interrupt lines that grew, the page's own counters through cdp-eval (the animations it is
# running, its canvases, the frames it asks for), and then the same window again with Chromium stopped (SIGSTOP) and
# started: what the machine costs without it is what Chromium costs. A busy loop of five seconds calibrates the
# guest's own per-process accounting, so a figure that cannot be trusted says so.
import argparse, json, os, re, shutil, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE)
sys.path.insert(0, HERE); sys.path.insert(0, QT)
import weight_q as W

HZ = os.sysconf('SC_CLK_TCK')
FIELDS = ['user', 'nice', 'system', 'idle', 'iowait', 'irq', 'softirq', 'steal', 'guest', 'guest_nice']


def log(*a):
    print(' '.join(str(x) for x in a), flush=True)


# --- the guest's own counters ------------------------------------------------------------------------------------
def kstat(g):
    """/proc/stat's first line, /proc/uptime and the softirq total, in one read"""
    o = g.sh('cat /proc/stat; echo ###; cat /proc/uptime', 40) or ''
    st, up = o.split('###', 1)[0], o.split('###', 1)[-1]
    d = {'fields': {}, 'soft': None, 'ctxt': None, 'intr': None, 'uptime': None, 'uptime_idle': None}
    for line in st.splitlines():
        p = line.split()
        if not p:
            continue
        if p[0] == 'cpu':
            d['fields'] = dict(zip(FIELDS, [int(x) for x in p[1:] if x.isdigit()]))
        elif p[0] == 'softirq':
            d['soft'] = [int(x) for x in p[1:] if x.isdigit()]
        elif p[0] == 'ctxt':
            d['ctxt'] = int(p[1])
        elif p[0] == 'intr':
            d['intr'] = int(p[1])
    nums = re.findall(r'[\d.]+', up)
    if nums:
        d['uptime'] = float(nums[0])
    if len(nums) > 1:
        d['uptime_idle'] = float(nums[1])
    return d


def irq(g):
    """every line of /proc/interrupts: 'its name' -> interrupts so far"""
    o = g.sh('cat /proc/interrupts', 40) or ''
    d = {}
    for line in o.splitlines():
        if ':' not in line:
            continue
        k, rest = line.split(':', 1)
        nums = re.findall(r'\d+', rest)
        if not nums:
            continue
        name = re.sub(r'\s+', ' ', rest).strip()
        name = re.sub(r'^[\d\s]+', '', name).strip()
        d[k.strip() + ' ' + name] = sum(int(x) for x in nums)
    return d


def pids(g):
    o = g.sh("ls /proc | grep -E '^[0-9]+$'", 30) or ''
    return sorted(int(x) for x in o.split() if x.isdigit())


def procs(g):
    """pid -> (comm, utime+stime ticks), in small batches: the whole /proc/*/stat overflows the console"""
    d = {}
    ps = pids(g)
    for i in range(0, len(ps), 20):
        o = g.sh('cat ' + ' '.join('/proc/%d/stat' % p for p in ps[i:i + 20]), 40) or ''
        for line in o.splitlines():
            m = re.match(r'^(\d+) \((.*)\)\s+(\S+)\s+(.*)$', line.strip())
            if not m:
                continue
            rest = m.group(4).split()
            if len(rest) < 13:
                continue
            try:
                d[int(m.group(1))] = (m.group(2), int(rest[11]) + int(rest[12]))
            except ValueError:
                pass
    return d


def delta(a, b, secs):
    return sorted([{'pid': p, 'comm': b[p][0], 'percent': round(100.0 * (b[p][1] - a[p][1]) / HZ / secs, 1)}
                   for p in b if p in a and b[p][1] > a[p][1]], key=lambda r: -r['percent'])


def pids_of(g, name):
    o = g.sh("ps -eo pid,comm | grep -w %s | awk '{print $1}'" % name, 30) or ''
    return [int(x) for x in o.split() if x.isdigit()]


# --- the page's own counters (cdp-eval, rudolf.debug=1) -----------------------------------------------------------
STATE = ("JSON.stringify({visible:document.visibilityState,saver:!!window.SAVER,"
         "screensaver_minutes:(typeof SYSC!=='undefined'?SYSC.ssmin:null),"
         "dynamic_background:(typeof S!=='undefined'?S.dyn:null),windows:document.querySelectorAll('.win').length,"
         "canvases:[].map.call(document.querySelectorAll('canvas'),function(c){return (c.id||c.className||'canvas')+':'+c.width+'x'+c.height}).slice(0,12),"
         "animations:[].map.call(document.getAnimations().filter(function(a){return a.playState=='running'}),function(a){"
         "var t=a.effect&&a.effect.target;return {name:a.animationName||a.transitionProperty||'?',"
         "target:t?(t.tagName.toLowerCase()+(t.id?'#'+t.id:'')+(t.className&&typeof t.className=='string'?'.'+t.className.split(' ')[0]:'')):'?',"
         "iterations:a.effect&&a.effect.getTiming?a.effect.getTiming().iterations:null}}).slice(0,25)})")
COUNT_ON = ("window.__pf=0;window.__pt0=performance.now();"
            "window.__pfq=requestAnimationFrame(function f(){window.__pf++;window.__pfq=requestAnimationFrame(f)});'ok'")
COUNT_OFF = "cancelAnimationFrame(window.__pfq);JSON.stringify([window.__pf,performance.now()-window.__pt0])"


def js(g, expr, t=60):
    """cdp-eval with the expression in a file: a long line stops the serial console's shell"""
    local = os.path.join(os.environ.get('TMPDIR', '/tmp'), 'fp.js')
    open(local, 'w').write(expr)
    g.put(local, '/tmp/fp.js')
    o = g.sh('cdp-eval "$(cat /tmp/fp.js)" 2>&1', t) or ''
    m = re.search(r'\{"id":1.*\}', o, re.S)
    if not m:
        return {'raw': o[-300:]}
    try:
        r = json.loads(m.group(0))
    except Exception:
        return {'raw': m.group(0)[:300]}
    res = r.get('result', {})
    if 'exceptionDetails' in res:
        return {'exception': (res['exceptionDetails'].get('exception', {}) or {}).get('description', '')[:300]}
    return res.get('result', {}).get('value')


def frames_per_second(g, secs=10):
    if not isinstance(js(g, COUNT_ON), str):
        return None
    time.sleep(secs)
    r = js(g, COUNT_OFF)
    try:
        n, ms = json.loads(r)
        return round(n * 1000.0 / ms, 1)
    except Exception:
        return None


# --- one window: the guest's CPU, its processes, its interrupts ---------------------------------------------------
def window(g, vm, secs, tag):
    a = kstat(g); i0 = irq(g); p0 = procs(g); c0 = W.cpu_seconds(vm.p.pid); t0 = time.time()
    time.sleep(secs)
    b = kstat(g); i1 = irq(g); p1 = procs(g); c1 = W.cpu_seconds(vm.p.pid); t1 = time.time()
    w = round(t1 - t0, 1)
    out = {'tag': tag, 'window_s': w, 'processes': len(p1)}
    fa, fb = a['fields'], b['fields']
    out['stat_fields'] = {k: fb.get(k, 0) - fa.get(k, 0) for k in FIELDS if k in fb}
    tot = sum(out['stat_fields'].values())
    if tot:
        out['guest_cpu_percent'] = round(100.0 * (tot - out['stat_fields'].get('idle', 0)
                                                  - out['stat_fields'].get('iowait', 0)) / tot * W.SMP, 1)
    if c0 is not None and c1 is not None:
        out['qemu_cpu_percent'] = round(100.0 * (c1 - c0) / w, 1)
    if a['soft'] and b['soft']:
        out['softirq_ticks'] = b['soft'][0] - a['soft'][0]
    if a['intr'] is not None and b['intr'] is not None:
        out['interrupts'] = b['intr'] - a['intr']
    if a['ctxt'] is not None and b['ctxt'] is not None:
        out['context_switches'] = b['ctxt'] - a['ctxt']
    if a['uptime'] is not None and b['uptime'] is not None:
        out['uptime_s'] = round(b['uptime'] - a['uptime'], 1)
    if a['uptime_idle'] is not None and b['uptime_idle'] is not None:
        out['uptime_idle_s'] = round(b['uptime_idle'] - a['uptime_idle'], 1)
    out['interrupt_lines'] = sorted([{'line': k, 'count': i1[k] - i0[k]} for k in i1 if k in i0 and i1[k] > i0[k]],
                                    key=lambda r: -r['count'])[:10]
    r = delta(p0, p1, w)
    out['top_processes'] = r[:12]
    out['processes_percent_sum'] = round(sum(x['percent'] for x in r), 1)
    log(tag, 'guest', out.get('guest_cpu_percent'), 'qemu', out.get('qemu_cpu_percent'),
        'processes', out['processes_percent_sum'], 'interrupts', out.get('interrupts'),
        'uptime', out.get('uptime_s'), 'idle', out.get('uptime_idle_s'))
    return out


def busy_loop(g, n, secs):
    """n busy loops for secs: each one's own utime+stime, in seconds (the guest's accounting, calibrated)"""
    ps = []
    for _ in range(n):
        o = g.sh("sh -c 'while :; do :; done' & echo $!", 20) or ''
        d = [x for x in o.split() if x.isdigit()]
        if d:
            ps.append(int(d[-1]))
    def own(pid):
        o = g.sh('cat /proc/%d/stat' % pid, 20) or ''
        m = re.search(r'^\d+ \((.*)\)\s+\S+\s+(.*)$', o, re.M)
        if not m:
            return None
        v = m.group(2).split()
        return int(v[11]) + int(v[12])
    t0 = time.time(); s0 = [own(p) for p in ps]
    time.sleep(secs)
    s1 = [own(p) for p in ps]; t1 = time.time()
    g.sh('kill %s' % ' '.join(map(str, ps)), 20)
    return {'wall_s': round(t1 - t0, 1),
            'cpu_s': [round((b - a) / HZ, 1) if a is not None and b is not None else None for a, b in zip(s0, s1)]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('release', help='a Rudolf OS release directory (vmlinuz, base.sfs, chromium.sfs, desktop.sfs, modules.sfs)')
    ap.add_argument('--out', default='.')
    ap.add_argument('--idle', type=int, default=300)
    ap.add_argument('--engine', choices=('chromium', 'native', 'lite'), default='chromium')
    ap.add_argument('--window', type=int, default=60)
    a = ap.parse_args()
    image = os.path.abspath(a.release)
    name = 'frames-probe'
    res = {'accel': W.accel(), 'engine': a.engine, 'idle_s': a.idle, 'window_s': a.window,
           'measured_utc': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}
    # the machine: weight_q.py's own line, and its own way of laying the release out on the drive (unchanged)
    qb, code = W.qemu_bin(), W.firmware()
    drive = os.path.abspath(f'{name}-drive.img'); tree = os.path.abspath(f'{name}-tree')
    shutil.rmtree(tree, ignore_errors=True)
    d = f'{tree}/os/system/a'; os.makedirs(d); os.makedirs(f'{tree}/etc'); os.makedirs(f'{tree}/home/rudolf')
    for n in ('vmlinuz', 'base.sfs', 'chromium.sfs', 'desktop.sfs', 'modules.sfs'):
        shutil.copy(os.path.join(image, n), f'{d}/{n}')
    open(f'{d}/complete', 'w').write('1\n')
    open(f'{tree}/os/system/state', 'w').write('good=a\nprev=\nnext=\ntries=0\nfailed=\n')
    open(f'{tree}/etc/rudolf-desktop-engine', 'w').write(a.engine + '\n')
    man = os.path.join(image, 'manifest.txt')
    if os.path.exists(man):
        open(f'{d}/RELEASE', 'w').write(open(man).read())
    mk = shutil.which('mkfs.ext4') or '/sbin/mkfs.ext4'
    import struct
    START, DMB = 2048, 3000
    data = os.path.abspath(f'{name}-data.img')
    subprocess.run(['truncate', '-s', f'{DMB}M', data], check=True)
    subprocess.run([mk, '-q', '-F', '-O', 'encrypt', '-L', 'RUDOLFDATA', '-m', '1', '-d', tree, data], check=True)
    shutil.rmtree(tree)
    with open(drive, 'wb') as f:
        f.truncate((START + DMB * 2048 + 2048) * 512); f.seek(510); f.write(b'\x55\xAA')
    with open(drive, 'r+b') as f:
        f.seek(446); f.write(struct.pack('<B3sB3sII', 0, b'\xfe\xff\xff', 0x83, b'\xfe\xff\xff', START, DMB * 2048))
        f.seek(START * 512)
        with open(data, 'rb') as x:
            shutil.copyfileobj(x, f)
    os.remove(data)
    args = [qb, '-machine', 'q35', '-accel', W.accel(), '-m', str(W.MEM), '-smp', str(W.SMP), '-display', 'none',
            '-drive', f'if=pflash,format=raw,unit=0,readonly=on,file={code}',
            '-vga', 'none', '-device', 'virtio-gpu-pci,xres=%d,yres=%d' % (W.W, W.H),
            '-device', 'virtio-balloon,id=balloon0,guest-stats-polling-interval=2',
            '-device', 'qemu-xhci', '-device', 'usb-tablet',
            '-device', 'virtio-net-pci,netdev=n0', '-netdev', 'user,id=n0',
            '-drive', f'file={drive},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=rudolfweight',
            '-kernel', os.path.join(image, 'vmlinuz'),
            '-append', 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1',
            '-qmp', 'unix:/tmp/wb-framesprobe.sock,server,nowait',
            '-serial', 'unix:/tmp/wb-framesprobe.ser,server,nowait']
    vm = W.Bench('framesprobe', args)
    g = W.serial(vm, 'framesprobe')
    try:
        f, secs = W.wait_desktop_rudolf(vm, int(os.environ.get('WB_BOOT_MAX', '1500')), g)
        res['boot_seconds'] = secs
        res['desktop_settled'] = secs is not None
        log('desktop up after', secs, 's')
        if secs is None:
            return res
        res['release'] = (g.sh('head -3 /os/system/a/RELEASE 2>/dev/null; uname -r', 20) or '').strip()
        res['engine_file'] = (g.sh('cat /persist/etc/rudolf-desktop-engine 2>/dev/null', 20) or '').strip()
        log('release:', res['release'].replace('\n', ' | '), '| engine:', res['engine_file'])
        log(f'idle {a.idle} s, as the benchmark has it')
        time.sleep(a.idle)
        res['page'] = js(g, STATE)
        res['frames_per_second'] = frames_per_second(g, 10)
        log('page:', json.dumps(res['page'])[:600])
        log('frames the page asks for:', res['frames_per_second'], 'per second')
        res['running'] = window(g, vm, a.window, 'chromium running')
        # (the guest's own view of the same window: cumulative CPU time per process, and top's ranking)
        res['ps_time'] = (g.sh('ps -eo pid,time,comm | sort -k2 -r | head -12', 40) or '').strip()
        res['top'] = (g.sh('top -b -n 2 -d 5 | head -30', 90) or '').strip()
        res['accounting'] = busy_loop(g, 2, 5)
        log('two busy loops of 5 s, their own CPU time:', res['accounting'])
        ch = pids_of(g, 'chrome')
        res['chrome_pids'] = ch
        if ch:
            g.sh('kill -STOP %s' % ' '.join(map(str, ch)), 20)
            res['chromium_stopped'] = window(g, vm, a.window, 'chromium stopped')
            g.sh('kill -CONT %s' % ' '.join(map(str, ch)), 20)
        res['again'] = window(g, vm, a.window, 'chromium running again')
        return res
    finally:
        try:
            vm.shot('final')
        except Exception:
            pass
        vm.stop()
        for p in (drive,):
            try:
                os.remove(p)
            except OSError:
                pass


if __name__ == '__main__':
    try:
        r = main()
    except Exception as e:
        import traceback; traceback.print_exc()
        r = {'error': repr(e)}
    p = os.path.join(os.environ.get('FP_OUT', '.'), 'frames-probe.json')
    json.dump(r, open(p, 'w'), indent=1)
    log('written', p)
    print(json.dumps(r, indent=1)[:8000], flush=True)
    sys.exit(0 if r.get('desktop_settled') else 1)
