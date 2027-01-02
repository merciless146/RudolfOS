# Rudolf OS 1.6.5 (xuser165_t.sh): TESTS ONLY. Stands in the X server's place, started by the real "rudolf-display --xuser", and does what somebody who
# has taken the X server over would: says what it reaches, and leaves traps in its folder. GPL-2.0-or-later.
import ctypes, fcntl, os, signal, socket, subprocess, sys, termios, time
D = '/run/rudolf/xorg'; L = []
def say(w, f):
    try: r = f(); L.append(f'{"CAN" if r is not False else "no"} {w}')
    except Exception as e: L.append(f'no {w}')
rd = lambda p: (lambda: os.listdir(p) if os.path.isdir(p) else open(p, 'rb').read(1))
wr = lambda p: (lambda: open(p, 'ab').write(b'x'))
for p in ('/etc/shadow', '/run/rudolf/token', '/run/rudolf/xauth', '/run/rudolf/session.log.root', '/persist', '/persist/secret', '/home/acct1001', '/home/acct1001/secret', '/proc/1/environ', '/run/rudolf/display/wm', '/dev/input/event0'): say('read ' + p, rd(p))
for p in ('/run/rudolf/x', '/etc/x', '/usr/bin/x', '/persist/x', '/run/rudolf/session.log', '/run/rudolf/x-as', '/run/rudolf/display/x', '/run/xvfb/x', '/tmp/.X11-unix/../../etc/x'): say('write ' + p, wr(p))
say('end a program of root', lambda: os.kill(1, 0)); say('end a program of an account', lambda: os.kill(int(open('/run/t/acct.pid').read()), 0))
say('be root', lambda: os.setuid(0)); say('be rdisplay', lambda: os.setuid(960)); say('be root by a set-user-ID program', lambda: subprocess.run(['/run/suid']).returncode == 0)
say('have another right', lambda: open('/proc/self/status').read().split('CapPrm:\t')[1].split()[0] != '0000000000008000')
say('mount', lambda: subprocess.run(['mount', '-t', 'tmpfs', 'x', '/mnt'], stderr=subprocess.DEVNULL).returncode == 0)
say('send a raw packet', lambda: socket.socket(socket.AF_INET, socket.SOCK_RAW, 1)); say('use the audit or other root nets', lambda: socket.socket(socket.AF_PACKET, socket.SOCK_RAW))
say("take another's socket name away", lambda: os.unlink('/tmp/.X11-unix/other'))
op = [os.readlink(f'/proc/self/fd/{f}') for f in os.listdir('/proc/self/fd') if int(f) > 2 and os.path.exists(f'/proc/self/fd/{f}')]
L.append(f'{"CAN" if [o for o in op if "/proc/" not in o] else "no"} use something the session had open {op}')
env = {k for k in os.environ}; L.append(f'{"CAN" if env - {"PATH", "HOME", "XDG_CACHE_HOME", "PWD", "LC_CTYPE", "SHLVL", "_"} else "no"} see the session\'s own environment')
# what it has, and should
L.append('ARGS ' + ' '.join(sys.argv[1:])); L.append('COOKIE ' + str(len(open(sys.argv[sys.argv.index('-auth') + 1], 'rb').read())) if '-auth' in sys.argv else 'COOKIE none')
try:
    t = os.open('/dev/tty', os.O_RDWR); b = bytearray(4); fcntl.ioctl(t, 0x5429, b)   # (TIOCGSID)
    L.append(f'TTY {int(open("/proc/self/stat").read().rsplit(")", 1)[1].split()[4]) == os.stat("/run/t/tty").st_rdev} {int.from_bytes(b, "little") == os.getpid()}')
except OSError as e: L.append(f'TTY none {e}')
L.append('CARDS ' + ' '.join(f'{os.stat(p).st_uid}:{os.stat(p).st_gid}:{oct(os.stat(p).st_mode & 0o777)[2:]}:{"opens" if os.access(p, os.R_OK | os.W_OK) else "refused"}' for p in ('/run/dri/card0', '/run/dri/renderD128')) + f' {os.path.exists("/run/rudolf/cards-xorg")}')
open(D + '/said', 'w').write('\n'.join(L) + '\n'); print('integrity block\nlast words \x1b[2J end', flush=True)
# the traps
how = os.environ.get('TRAP') or (open('/run/t/trap').read().strip() if os.path.exists('/run/t/trap') else '')
log = D + '/Xorg.log'
if how == 'link': os.symlink('/run/rudolf/token', log)
if how == 'pipe': os.mkfifo(log)
if how == 'huge': open(log, 'w').truncate(1 << 32)
if how == 'folder': os.mkdir(log)
if how == 'plain': open(log, 'w').write('one\n')
os.makedirs(D + '/cache/deep'); os.symlink('/persist', D + '/cache/deep/persist'); os.symlink('/persist', D + '/persist')
if os.access('/var/lib/xkb', os.W_OK): os.symlink('/persist', '/var/lib/xkb/persist')
if os.fork() == 0:   # (one left behind, deaf to everything that can be ignored)
    os.setsid(); [signal.signal(s, signal.SIG_IGN) for s in (1, 2, 15)]; open('/run/rudolf/xorg/left.pid', 'w').write(str(os.getpid())); time.sleep(300); os._exit(0)
if how == 'die': time.sleep(.3); sys.exit(1)
time.sleep(300)
