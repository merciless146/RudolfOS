#!/usr/bin/env python3
# A made-up drive for rudolf-gpt's checks (docs/plan-1.6.3.md Part 6): a sparse image file with a protective MBR, a GPT
# (both CRC32s right unless asked), and partitions whose first bytes look like what they stand for.
#   mkgpt.py OUT SIZE_MIB [--bad-header|--bad-entries|--overlap|--mbr] PART...
#   PART: KIND:START_MIB:SIZE_MIB[:NAME]   KIND: esp msr windows bitlocker winrecovery rudolfdata linux fat data
import sys, struct, zlib, uuid
T = {'esp': 'C12A7328-F81F-11D2-BA4B-00A0C93EC93B', 'msr': 'E3C9E316-0B5C-4DB8-817D-F92DF00215AE',
     'windows': 'EBD0A0A2-B9E5-4433-87C0-68B6B72699C7', 'bitlocker': 'EBD0A0A2-B9E5-4433-87C0-68B6B72699C7',
     'fat': 'EBD0A0A2-B9E5-4433-87C0-68B6B72699C7', 'data': 'EBD0A0A2-B9E5-4433-87C0-68B6B72699C7',
     'winrecovery': 'DE94BBA4-06D1-4D40-A16A-BFD50179D6AC', 'rudolfdata': '0FC63DAF-8483-4772-8E79-3D69D8477DE4',
     'linux': '0FC63DAF-8483-4772-8E79-3D69D8477DE4'}
out, size = sys.argv[1], int(sys.argv[2]); flags = [a for a in sys.argv[3:] if a.startswith('--')]; parts = [a for a in sys.argv[3:] if not a.startswith('--')]
S = 512; n = size * 2048
f = open(out, 'wb'); f.truncate(n * S)
def at(lba, b): f.seek(lba * S); f.write(b)
if '--mbr' in flags:   # an old MBR disk: one NTFS partition, no GPT
    e = struct.pack('<B3sB3sII', 0, b'\0\0\0', 7, b'\0\0\0', 2048, n - 2048)
    at(0, b'\0' * 446 + e + b'\0' * 48 + b'\x55\xaa'); f.close(); sys.exit(0)
at(0, b'\0' * 446 + struct.pack('<B3sB3sII', 0, b'\0\0\0', 0xEE, b'\0\0\0', 1, min(n - 1, 0xFFFFFFFF)) + b'\0' * 48 + b'\x55\xaa')
ents = bytearray(128 * 128)
for i, p in enumerate(parts):
    k, a, s, *nm = p.split(':'); a, s = int(a) * 2048, int(s) * 2048
    if '--overlap' in flags and i == 1: a -= 2048
    name = (nm[0] if nm else k).encode('utf-16-le')[:72]
    ents[i * 128:(i + 1) * 128] = uuid.UUID(T[k]).bytes_le + uuid.uuid4().bytes_le + struct.pack('<QQQ', a, a + s - 1, 0) + name.ljust(72, b'\0')
    first = {'windows': b'\xebR\x90NTFS    ', 'bitlocker': b'\xebX\x90-FVE-FS-', 'fat': b'\xebX\x90MSDOS5.0' + b'\0' * 71 + b'FAT32   '}.get(k)
    if first: at(a, first)
    if k == 'rudolfdata':   # an ext4 superblock's magic and label
        sb = bytearray(1024); sb[56:58] = b'\x53\xef'; sb[120:130] = b'RUDOLFDATA'; at(a + 2, bytes(sb))
ec = zlib.crc32(bytes(ents)) & 0xffffffff
if '--bad-entries' in flags: ec ^= 1
h = bytearray(struct.pack('<8sIIIIQQQQ16sQIII', b'EFI PART', 0x10000, 92, 0, 0, 1, n - 1, 34, n - 34, uuid.uuid4().bytes_le, 2, 128, 128, ec))
c = zlib.crc32(bytes(h)) & 0xffffffff
if '--bad-header' in flags: c ^= 1
h[16:20] = struct.pack('<I', c)
at(1, bytes(h)); at(2, bytes(ents)); f.close()
