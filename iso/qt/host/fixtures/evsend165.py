# dispuser165_t.sh: evsend165.py PIPE TYPE CODE VALUE [...]: input events into a stand-in device (evshim165.c), each with its SYN
import os, struct, sys
f = os.open(sys.argv[1], os.O_WRONLY); a = [int(x) for x in sys.argv[2:]]
for i in range(0, len(a), 3): os.write(f, struct.pack('llHHi', 0, 0, *a[i:i + 3]) + struct.pack('llHHi', 0, 0, 0, 0, 0))
