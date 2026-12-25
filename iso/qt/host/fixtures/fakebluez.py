#!/usr/bin/python3
"""A stand-in for bluetoothd on a bus of the test's own, for btexit164_t.sh: an adapter, a phone and headphones, both connected, with the
objects a real one has for them (media, transport, battery), so the real bluetoothctl has something to talk to.  fakebluez.py BUS"""
import dbus, dbus.service, dbus.mainloop.glib, sys
from gi.repository import GLib
dbus.mainloop.glib.DBusGMainLoop(set_as_default=True)
bus = dbus.bus.BusConnection('unix:path=' + sys.argv[1])
P, OM = 'org.freedesktop.DBus.Properties', 'org.freedesktop.DBus.ObjectManager'
OBJS = {}
class Obj(dbus.service.Object):
    def __init__(self, path, ifs): super().__init__(bus, path); self.ifs = ifs; OBJS[path] = self
    @dbus.service.method(P, in_signature='ss', out_signature='v')
    def Get(self, i, n): return self.ifs[i][n]
    @dbus.service.method(P, in_signature='s', out_signature='a{sv}')
    def GetAll(self, i): return dbus.Dictionary(self.ifs.get(i, {}), signature='sv')
    @dbus.service.method(P, in_signature='ssv')
    def Set(self, i, n, v): self.ifs[i][n] = v; self.PropertiesChanged(i, {n: v}, [])
    @dbus.service.signal(P, signature='sa{sv}as')
    def PropertiesChanged(self, i, c, v): pass
class Root(dbus.service.Object):
    @dbus.service.method(OM, out_signature='a{oa{sa{sv}}}')
    def GetManagedObjects(self): return {dbus.ObjectPath(p): {i: dbus.Dictionary(d, signature='sv') for i, d in o.ifs.items()} for p, o in OBJS.items()}
A = '/org/bluez/hci0'
def uuids(*u): return dbus.Array(['0000%s-0000-1000-8000-00805f9b34fb' % x for x in u], signature='s')
def device(mac, name, icon, *u):
    Obj(A + '/dev_' + mac.replace(':', '_'), {'org.bluez.Device1': dict(Address=mac, AddressType='public', Name=name, Alias=name, Icon=icon, Paired=True, Bonded=True,
        Trusted=False, Blocked=False, LegacyPairing=False, Connected=True, UUIDs=uuids(*u), Adapter=dbus.ObjectPath(A)), 'org.bluez.Battery1': dict(Percentage=dbus.Byte(80))})
root = Root(bus, '/')
Obj('/org/bluez', {'org.bluez.AgentManager1': {}, 'org.bluez.ProfileManager1': {}})
Obj(A, {'org.bluez.Adapter1': dict(Address='00:11:22:33:44:55', AddressType='public', Name='rudolf', Alias='rudolf', Powered=True, Discoverable=False, Pairable=True, Discovering=False,
    UUIDs=uuids('110a', '110b')), 'org.bluez.Media1': dict(SupportedUUIDs=uuids('110a')), 'org.bluez.GattManager1': {}})
device('DC:F0:90:56:8E:AE', 'A phone', 'phone', '110a', '111f')
device('AA:BB:CC:DD:EE:10', 'Headphones', 'audio-headset', '110b')
name = dbus.service.BusName('org.bluez', bus)
GLib.MainLoop().run()
