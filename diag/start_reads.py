#!/usr/bin/env python3
"""What the start reads before the kernel, and when: QEMU + OVMF, Secure Boot on.
start_reads.py CODE.fd VARS.fd DISK.img OUT.json [--bus nvme|usb|sata] [--bps N] [--accel kvm|tcg] [--esp-start SECTOR] [--key S:NAME] [--tpm no]"""
import argparse, json, os, re, shutil, socket, subprocess, sys, tempfile, time
a=argparse.ArgumentParser(); a.add_argument('code'); a.add_argument('vars'); a.add_argument('disk'); a.add_argument('out')
a.add_argument('--bus',default='nvme'); a.add_argument('--bps',type=int,default=0); a.add_argument('--iops',type=int,default=0); a.add_argument('--accel',default='tcg'); a.add_argument('--esp-start',type=int,default=26356)
a.add_argument('--limit',type=int,default=240); a.add_argument('--enter',type=float,default=0); a.add_argument('--hold',default='',help='a key pressed again and again from the start'); a.add_argument('--tpm',action='store_true'); a.add_argument('--shotat',type=float,default=0)
o=a.parse_args()
t=tempfile.mkdtemp(prefix='sr'); v=t+'/vars.fd'; shutil.copy(o.vars,v)
esp=t+'/esp.img'
with open(o.disk,'rb') as f: f.seek(o.esp_start*512); b=f.read(61440*512)
open(esp,'wb').write(b)
# files -> byte ranges in the ESP
import struct
bps,spc,res,nf,rootn=struct.unpack_from('<HBHBH',b,11); spf=struct.unpack_from('<H',b,22)[0]
fat32=spf==0
if fat32: spf=struct.unpack_from('<I',b,36)[0]
dat=(res+nf*spf)*bps+((rootn*32+bps-1)//bps)*bps; cs=spc*bps
names=[]
r=subprocess.run(['mdir','-/','-b','-a','-i',esp,'::'],capture_output=True,text=True).stdout.split('\n')
for n in r:
    n=n.strip()
    if not n or n.endswith('/'): continue
    m=subprocess.run(['mshowfat','-i',esp,n],capture_output=True,text=True).stdout
    for x,y in re.findall(r'<(\d+)(?:-(\d+))?>',m):
        x=int(x); y=int(y or x); names.append((dat+(x-2)*cs,dat+(y-1)*cs,n[2:]))
def who(off):
    off-=o.esp_start*512
    if off<0: return '(before the partition)'
    if off<dat: return '(FAT and root folder)'
    for s,e,n in names:
        if s<=off<e: return n
    return '(folders, other)'
thr=(f',throttling.bps-read={o.bps}' if o.bps else '')+(f',throttling.iops-read={o.iops}' if o.iops else '')
dev={'nvme':['-device','nvme,drive=d,serial=x,bootindex=0'],'usb':['-device','qemu-xhci','-device','usb-storage,drive=d,bootindex=0'],'sata':['-device','ide-hd,drive=d,bus=ide.0,bootindex=0']}[o.bus]
q=t+'/q'; log=t+'/log'
cmd=['qemu-system-x86_64','-machine','q35,smm=on','-global','driver=cfi.pflash01,property=secure,value=on','-accel',o.accel,'-m','3072','-smp','2','-vga','std','-display','none','-nic','none',
 '-drive',f'if=pflash,format=raw,unit=0,file={o.code},readonly=on','-drive',f'if=pflash,format=raw,unit=1,file={v}',
 '-drive',f'file={o.disk},format=raw,if=none,id=d,snapshot=on{thr}']+dev+['-qmp',f'unix:{q},server,nowait','-no-reboot','-trace','blk_co_preadv','-msg','timestamp=on','-D',log]
if o.accel=='kvm': cmd+=['-cpu','host']
else: cmd+=['-cpu','max']
if o.tpm:
    os.mkdir(t+'/tpm'); tp=subprocess.Popen(['swtpm','socket','--tpm2','--tpmstate','dir='+t+'/tpm','--ctrl','type=unixio,path='+t+'/tpm/s','--terminate'],stderr=subprocess.DEVNULL)
    time.sleep(.5); cmd+=['-chardev','socket,id=tc,path='+t+'/tpm/s','-tpmdev','emulator,id=tp,chardev=tc','-device','tpm-crb,tpmdev=tp']
T0=time.time(); p=subprocess.Popen(cmd,stderr=open(t+'/err','w'))
for _ in range(100):
    if os.path.exists(q): break
    time.sleep(.05)
s=socket.socket(socket.AF_UNIX); s.connect(q); f=s.makefile('rw')
def qmp(c,**k):
    f.write(json.dumps({'execute':c,'arguments':k})+'\n'); f.flush()
    while True:
        l=f.readline()
        if not l: raise EOFError
        j=json.loads(l)
        if 'return' in j or 'error' in j: return j
f.readline(); qmp('qmp_capabilities')
kern=None; lk=0; samples=[]; sent=False; dec=None
while time.time()-T0<o.limit:
    r=qmp('human-monitor-command',**{'command-line':'info registers'}).get('return','')
    m=re.search(r'RIP=([0-9a-f]+)',r); now=time.time()-T0
    if m:
        ip=int(m.group(1),16); samples.append((round(now,3),m.group(1)))
        if ip>>40==0xffffff: kern=now; break
    if o.hold and now-lk>.15 and now<8:
        lk=now; qmp('send-key',keys=[{'type':'qcode','data':o.hold}])
    if o.shotat and now>o.shotat: qmp('screendump',filename=o.out[:-5]+'.ppm'); break
    if o.enter and not sent and now>o.enter: qmp('send-key',keys=[{'type':'qcode','data':'ret'}]); sent=True
    time.sleep(.02)
if not o.shotat:
    try: qmp('screendump',filename=o.out[:-5]+'.ppm')
    except Exception: pass
time.sleep(.2); p.terminate(); p.wait()
raw=open(log).read() or open(t+'/err').read()
ev=[]
for l in raw.split('\n'):
    m=re.search(r'blk_co_preadv blk (\S+) bs (\S+) offset (?:0x)?([0-9a-f]+) bytes (?:0x)?([0-9a-f]+)',l)
    if not m: continue
    ts=re.search(r'(\d{4}-\d\d-\d\dT[\d:.]+)Z',l) or re.search(r'\d+@(\d+\.\d+):',l)
    ev.append((ts.group(1) if ts else '',m.group(1),m.group(3),m.group(4)))
json.dump({'cmd':' '.join(cmd),'T0':T0,'kernel':kern,'samples':samples,'raw_lines':raw.split('\n')[:30],'names':names,'dat':dat,'cs':cs,'ev':ev},open(o.out,'w'))


# the phases
import datetime
def when(e): return (float(e) if re.fullmatch(r'[\d.]+',e) else datetime.datetime.fromisoformat(e+'+00:00').timestamp())-T0
E=[(when(e[0]),who(int(e[2])),int(e[3])) for e in ev if not (int(e[2])==0 and int(e[3])>400000)]
def first(n,after=0): return next((x[0] for x in E if x[1].endswith(n) and x[0]>=after),None)
sh=first('BOOTX64.EFI'); menu=first('grubx64.efi'); k=[x for x in E if x[1].endswith('/rudolf.efi')]
big=[x for x in k if x[2]>=65536][1:]
rd=lambda x: round(x,3) if x is not None else None
R={'shim_read':rd(sh),'menu_read':rd(menu),'menu_up':rd(max((x[0] for x in E if x[1].endswith('mmx64.efi')),default=None)),'chosen':rd(big[0][0] if big else None),'kernel_file_read':rd(big[-1][0] if big else None),'kernel_runs':rd(kern),
 'bytes':{n:sum(x[2] for x in E if x[1]==n) for n in sorted({x[1] for x in E})},'reads':len(E)}
if big and kern:
    # where the processor was between the last read and the kernel: by 1 MiB of address
    reg=[]; 
    for ts,ip in samples:
        if ts<big[-1][0]: continue
        g=ip[:-5]
        if g!='00000000'+'7e3' and (not reg or reg[-1][0]!=g): reg.append([g,ts,ts])
        elif reg and g==reg[-1][0]: reg[-1][2]=ts
    R['after_read']=[(g,round(b-a,3)) for g,a,b in reg]
    R['menu_wait']=rd(big[0][0]-R['menu_up']); R['read_kernel']=rd(big[-1][0]-big[0][0]); R['check_unpack']=rd(kern-big[-1][0]); R['before_menu_shim_on']=rd(R['menu_up']-sh)
print(json.dumps(R))
