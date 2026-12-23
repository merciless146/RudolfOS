# made-up RAR archives for unarc164_t.sh, written by hand (RAR 5 and RAR 4, every file stored): no free program makes a RAR.
#   python3 mkrar.py FOLDER
import struct, zlib, sys
def vint(n):
    o = b''
    while True:
        b = n & 0x7f; n >>= 7
        if n: o += bytes([b | 0x80])
        else: return o + bytes([b])
def rar5(files, volume=False, link=None):
    def block(body): h = vint(len(body)) + body; return struct.pack('<I', zlib.crc32(h)) + h
    out = b'Rar!\x1a\x07\x01\x00' + block(vint(1) + vint(0) + vint(1 if volume else 0))
    for name, data, *more in files:
        isdir = name.endswith('/'); nm = name.rstrip('/').encode(); crc = more[0] if more else zlib.crc32(data); size = more[1] if len(more) > 1 else len(data)
        fflags = (1 if isdir else 0) | 4   # directory, CRC32 present
        body = vint(2) + vint(2) + vint(0 if isdir else len(data)) + vint(fflags) + vint(size) + vint(0o40755 if isdir else 0o100644) + struct.pack('<I', 0 if isdir else crc) + vint(0) + vint(1) + vint(len(nm)) + nm
        out += block(body) + (b'' if isdir else data)
    return out + block(vint(5) + vint(0) + vint(0))
def rar4(files, volume=False):
    def hdr(t, flags, rest, add=0): b = bytes([t]) + struct.pack('<HH', flags, 7 + len(rest)) + rest; return struct.pack('<H', zlib.crc32(b) & 0xffff) + b
    out = b'Rar!\x1a\x07\x00' + hdr(0x73, 1 if volume else 0, b'\0' * 6)
    for name, data in files:
        nm = name.encode()
        rest = struct.pack('<IIBIIBBHI', len(data), len(data), 2, zlib.crc32(data), 0x5a8e3100, 29, 0x30, len(nm), 0x20) + nm
        out += hdr(0x74, 0x8000, rest) + data
    return out + hdr(0x7b, 0x4000, b'')
if __name__ == '__main__':
    d = sys.argv[1]; G = b'made-up game ' * 40
    w = lambda n, b: open(d + '/' + n, 'wb').write(b)
    w('five.rar', rar5([('Docs/', b''), ('Docs/read me.txt', b'first\n'), ('Docs/Readme.TXT', b'second\n'), ('na\xc3\xafve.txt'.encode('latin1').decode('utf8'), b'name\n'), ('MADE UP RACER.cdi', G)]))
    w('four.rar', rar4([('old\\note.txt', b'from RAR 4\n'), ('game.sfc', G)]))
    w('part.rar', rar5([('a.txt', b'a')], volume=True)); w('part4.rar', rar4([('a.txt', b'a')], volume=True))
    w('outside.rar', rar5([('ok.txt', b'ok'), ('../escaped.txt', b'no')])); w('abs.rar', rar5([('/tmp/abs.txt', b'no')]))
    w('badcrc.rar', rar5([('good.txt', b'good'), ('bad.txt', b'the bytes changed', 12345)]))
    w('liar.rar', rar5([('small.txt', b'x' * 5000, zlib.crc32(b'x' * 5000), 10)]))
    w('cut.rar', rar5([('whole.txt', b'whole'), ('cut.txt', b'y' * 4000)])[:-2000])
    w('nogame.rar', rar5([('notes.txt', b'no game here')]))
    w('gdi.rar', rar5([('Disc/disc.gdi', b'1\n1 0 4 2352 track01.bin 0\n'), ('Disc/track01.bin', G)]))
    w('ctl.rar', rar5([('fine.txt', b'fine'), ('bad\nname.txt', b'x')]))
