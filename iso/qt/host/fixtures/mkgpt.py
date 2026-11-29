#!/usr/bin/env python3
# A made-up drive for rudolf-gpt's and the install-beside plan's checks (docs/plan-1.6.3.md Part 12, item 3): a sparse
# image file with a protective MBR, a primary GPT and its backup at the drive's end (every CRC32 right unless a case breaks
# one), and partitions whose first bytes look like what they stand for. Small sizes keep the checks fast.
#   mkgpt.py OUT SIZE_MIB [FLAG...] PART...
#   PART: KIND:START_MIB:SIZE_MIB[:NAME]   KIND: esp msr windows bitlocker winrecovery rudolfdata linux swap fat data
#   FLAG: --bad-header --bad-entries --overlap --mbr --bad-backup --no-backup --backup-moved --hybrid
#         --sector4k (4096-byte sectors: SIZE_MIB and the partitions still in MiB)
import sys, struct, zlib, uuid
T = {'esp': 'C12A7328-F81F-11D2-BA4B-00A0C93EC93B', 'msr': 'E3C9E316-0B5C-4DB8-817D-F92DF00215AE',
     'windows': 'EBD0A0A2-B9E5-4433-87C0-68B6B72699C7', 'bitlocker': 'EBD0A0A2-B9E5-4433-87C0-68B6B72699C7',
     'fat': 'EBD0A0A2-B9E5-4433-87C0-68B6B72699C7', 'data': 'EBD0A0A2-B9E5-4433-87C0-68B6B72699C7',
     'winrecovery': 'DE94BBA4-06D1-4D40-A16A-BFD50179D6AC', 'rudolfdata': '0FC63DAF-8483-4772-8E79-3D69D8477DE4',
     'linux': '0FC63DAF-8483-4772-8E79-3D69D8477DE4', 'swap': '0657FD6D-A4AB-43C4-84E5-0933C84B4F4F'}
out, size = sys.argv[1], int(sys.argv[2]); flags = [a for a in sys.argv[3:] if a.startswith('--')]; parts = [a for a in sys.argv[3:] if not a.startswith('--')]
S = 4096 if '--sector4k' in flags else 512; M = 1048576 // S; n = size * M
f = open(out, 'wb'); f.truncate(n * S)
def at(lba, b): f.seek(lba * S); f.write(b)
if '--mbr' in flags:   # an old MBR drive: one NTFS partition, no GPT
    e = struct.pack('<B3sB3sII', 0, b'\0\0\0', 7, b'\0\0\0', M, n - M)
    at(0, b'\0' * 446 + e + b'\0' * 48 + b'\x55\xaa'); f.close(); sys.exit(0)
pm = struct.pack('<B3sB3sII', 0, b'\0\0\0', 0xEE, b'\0\0\0', 1, min(n - 1, 0xFFFFFFFF))
if '--hybrid' in flags: pm += struct.pack('<B3sB3sII', 0x80, b'\0\0\0', 7, b'\0\0\0', M, M); at(0, b'\0' * 446 + pm + b'\0' * 32 + b'\x55\xaa')
else: at(0, b'\0' * 446 + pm + b'\0' * 48 + b'\x55\xaa')
ents = bytearray(128 * 128); esec = len(ents) // S
for i, p in enumerate(parts):
    k, a, s, *nm = p.split(':'); a, s = int(a) * M, int(s) * M
    if '--overlap' in flags and i == 1: a -= M
    name = (nm[0] if nm else k).encode('utf-16-le')[:72]
    ents[i * 128:(i + 1) * 128] = uuid.UUID(T[k]).bytes_le + uuid.uuid4().bytes_le + struct.pack('<QQQ', a, a + s - 1, 0) + name.ljust(72, b'\0')
    first = {'windows': b'\xebR\x90NTFS    ', 'bitlocker': b'\xebX\x90-FVE-FS-', 'fat': b'\xebX\x90MSDOS5.0' + b'\0' * 71 + b'FAT32   '}.get(k)
    if first: f.seek(a * S); f.write(first)
    if k == 'rudolfdata':   # an ext4 superblock's magic and label, 1024 bytes in
        sb = bytearray(1024); sb[56:58] = b'\x53\xef'; sb[120:130] = b'RUDOLFDATA'; f.seek(a * S + 1024); f.write(bytes(sb))
ec = zlib.crc32(bytes(ents)) & 0xffffffff
if '--bad-entries' in flags: ec ^= 1
disk = uuid.uuid4().bytes_le; fu, lu = 2 + esec, n - 2 - esec
alt = n - 1 - (M if '--backup-moved' in flags else 0)
def hdr(my, other, pe, bad=False):
    h = bytearray(struct.pack('<8sIIIIQQQQ16sQIII', b'EFI PART', 0x10000, 92, 0, 0, my, other, fu, lu, disk, pe, 128, 128, ec))
    c = zlib.crc32(bytes(h)) & 0xffffffff
    h[16:20] = struct.pack('<I', c ^ (1 if bad else 0)); return bytes(h)
at(1, hdr(1, alt, 2, '--bad-header' in flags)); at(2, bytes(ents))
if '--no-backup' not in flags:
    at(alt - esec, bytes(ents)); at(alt, hdr(alt, 1, alt - esec, '--bad-backup' in flags))
f.close()
