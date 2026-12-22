#!/usr/bin/env python3
# docs/plan-1.6.4.md Part 28, item 1a: pads164_t.sh's helpers (root, on a throw-away machine with udev).
#   pads164.py mon SECONDS OUT     listen as libudev's listeners do (udev's netlink group): for each device udev
#                                  announces under /dev/input or /dev/hidraw*, the node's group and mode at that moment
#   pads164.py uhid KIND SECONDS   a made-up HID device through uhid, bound as a real USB device is (hid-generic, or
#                                  its maker's driver): pad, keyboard, mouse, fido, padkbd (a pad and a keyboard in one),
#                                  known (a PlayStation-style pad's numbers, which its driver takes first)
import json, os, socket, struct, sys, time

DESC = {
    # a gamepad: 16 buttons, X/Y/Z/Rz, a hat (as the measurement's pad)
    'pad': '05010905a101050919012910150025017501951081020501093009310932093515002600ff7508950481020939150025073500463b0165147504950181427504950181 03c0',
    # a boot keyboard: the modifiers and 101 keys (ESC, the digits, Q to D among them)
    'keyboard': '05010906a101050719e029e71500250175019508810295017508810195067508150025650507190029658100c0',
    # a three-button mouse
    'mouse': '05010902a1010901a100050919012903150025019503750181029501750581010501093009311581257f750895028106c0c0',
    # a FIDO security key: usage page 0xF1D0, 64-byte reports
    'fido': '06d0f10901a10109201500 26ff0075089540810209211500 26ff007508954091 02c0',
}
DESC['padkbd'] = ('05010905a10185010509190129101500250175019510810205010930093115002600ff750895028102c0'
                  '05010906a1018502050719e029e71500250175019508810295067508150025650507190029658100c0')
DESC['known'] = DESC['pad']
IDS = {'pad': (0x1209, 0x0c2a), 'keyboard': (0x1209, 0x0c2b), 'mouse': (0x1209, 0x0c2c), 'fido': (0x1209, 0x0c2d),
       'padkbd': (0x1209, 0x0c2e), 'known': (0x054c, 0x0ce6)}


def mon(secs, out):
    s = socket.socket(socket.AF_NETLINK, socket.SOCK_RAW, 15)   # NETLINK_KOBJECT_UEVENT
    s.bind((0, 2))                                              # udev's own group: events after udev's rules
    s.settimeout(0.2)
    seen = []
    open(out + '.ready', 'w').close()
    end = time.time() + secs
    while time.time() < end:
        try:
            d = s.recv(65536)
        except socket.timeout:
            continue
        if not d.startswith(b'libudev\0'):
            continue
        off, ln = struct.unpack_from('=II', d, 16)
        p = dict(x.split('=', 1) for x in d[off:off + ln].decode('utf-8', 'replace').split('\0') if '=' in x)
        dn = p.get('DEVNAME', '')
        if p.get('ACTION') not in ('add', 'change') or not (dn.startswith('/dev/input/') or dn.startswith('/dev/hidraw')):
            continue
        try:
            st = os.stat(dn)                                     # at once: what a listener finds when it opens it
            gm = [st.st_gid, oct(st.st_mode & 0o777)[2:]]
        except OSError:
            gm = [None, None]
        name = ''
        for f in ('device/name', 'device/uevent'):
            try:
                t = open('/sys' + p['DEVPATH'] + '/' + f).read()
            except OSError:
                continue
            name = t.strip() if f == 'device/name' else next((l[9:] for l in t.splitlines() if l.startswith('HID_NAME=')), '')
            if name:
                break
        kbd = False
        try:
            w = open('/sys' + p['DEVPATH'] + '/device/capabilities/key').read().split()[-1].rjust(16, '0')
            kbd = w[8:].lower() in ('fffffffe', 'ffffffff')   # a whole keyboard's keys (joyperm's test)
        except (OSError, IndexError):
            pass
        seen.append({'node': dn, 'kbd': kbd, 'action': p['ACTION'], 'name': name, 'gid': gm[0], 'mode': gm[1],
                     'pad': p.get('RUDOLF_PAD', ''), 'hidraw': p.get('RUDOLF_HIDRAW', '')})
        with open(out, 'w') as f:
            json.dump(seen, f)
    with open(out, 'w') as f:
        json.dump(seen, f)


def uhid(kind, secs):
    rd = bytes.fromhex(DESC[kind].replace(' ', ''))
    vid, pid = IDS[kind]
    name = ('Rudolf test %s' % kind).encode()
    fd = os.open('/dev/uhid', os.O_RDWR)
    ev = struct.pack('<I128s64s64sHHIIII4096s', 11, name, b'rudolf-test/0', b'', len(rd), 0x03, vid, pid, 0x100, 0, rd)
    os.write(fd, ev + b'\0' * (4380 - len(ev)))
    time.sleep(secs)
    os.write(fd, struct.pack('<I', 1) + b'\0' * 4376)        # UHID_DESTROY
    os.close(fd)


if __name__ == '__main__':
    if sys.argv[1] == 'mon':
        mon(float(sys.argv[2]), sys.argv[3])
    else:
        uhid(sys.argv[2], float(sys.argv[3]))
