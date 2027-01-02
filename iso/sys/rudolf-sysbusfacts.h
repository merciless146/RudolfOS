/* rudolf-sysbusfacts.h (1.6.5, docs/plan-1.6.5.md Part 10, item 2; included by rudolf-sysbus.c only): what Debian's system bus knows, gathered
 * outside Debian by the process "sysbus-facts" (rudolf-sysbus.c says what it may do). It gathers when the other process says 'A' (a program has
 * connected), watches the kernel's network, drives and BlueZ for changes until it says 'I' (none is left), and sends each new list whole:
 *   its length and the number of the 'A' it is for, 4 bytes each, then lines:  S name [root of its objects]   O path   I interface   P name kind value
 * with tabs between; a value's parts have VS between them. What others named (a Bluetooth device, a drive) is cleaned before it is a line.
 * Left out on purpose: a Wi-Fi network's name and those nearby, Bluetooth devices that are not paired, serial numbers, what is on a drive.
 * SPDX-License-Identifier: GPL-2.0-or-later */
#ifndef RUDOLF_SYSBUSFACTS_H
#define RUDOLF_SYSBUSFACTS_H
#include <dirent.h>
#include <linux/netlink.h>
#include <linux/rtnetlink.h>
#include <net/if.h>
#include <sys/sysmacros.h>
#ifndef SF_SYS
#define SF_SYS "/sys"                               /* (host tests: a folder of their own) */
#endif
#ifndef SF_BLOCK
#define SF_BLOCK SF_SYS "/block"
#endif
#ifndef SF_BT
#define SF_BT SF_SYS "/class/bluetooth"
#endif
#ifndef SF_BUS
#define SF_BUS "/run/dbus/system_bus_socket"        /* Rudolf OS's own */
#endif
#define SF_MAX (1024 * 1024)   /* bytes of a list */
#define SF_EACH 64             /* network adapters, drives, devices shown */
#define SF_SETTLE 250          /* ms after a change before the list is made again */
#define SF_APART 1000          /* ms between two lists */
#define SF_BTRETRY 10000       /* ms before BlueZ is looked for again, with an adapter there and no BlueZ */
#define SF_BTMS 1500           /* ms BlueZ is waited for */

static void __attribute__((format(printf, 2, 3))) f_line(wb *w, const char *f, ...)
{
	char t[3000]; va_list a; va_start(a, f); int n = vsnprintf(t, sizeof t, f, a); va_end(a); if (n < 0 || (size_t)n >= sizeof t || w->n > SF_MAX - sizeof t) return; w_raw(w, t, (size_t)n); w_raw(w, "\n", 1);
}
/* what is not a whole UTF-8 character, or is a control character, is a ? (a D-Bus text must be UTF-8: a program is ended for one that is not) */
static void f_clean(char *t)
{
	for (unsigned char *s = (unsigned char *)t; *s;) {
		int n = *s < 0x80 ? 1 : *s >= 0xc2 && *s < 0xe0 ? 2 : (*s & 0xf0) == 0xe0 ? 3 : *s >= 0xf0 && *s < 0xf5 ? 4 : 0, ok = n && *s >= 32 && *s != 127;
		for (int i = 1; ok && i < n; i++) ok = (s[i] & 0xc0) == 0x80;
		if (ok && ((s[0] == 0xe0 && s[1] < 0xa0) || (s[0] == 0xed && s[1] > 0x9f) || (s[0] == 0xf0 && s[1] < 0x90) || (s[0] == 0xf4 && s[1] > 0x8f) || (s[0] == 0xc2 && s[1] < 0xa0))) ok = 0;
		if (ok) s += n; else *s++ = '?';
	}
}
static int f_read(char *o, size_t on, const char *fmt, ...)   /* a small file's first line, cleaned, without the spaces around it */
{
	char p[700]; va_list a; va_start(a, fmt); vsnprintf(p, sizeof p, fmt, a); va_end(a); *o = 0;
	int f = open(p, O_RDONLY | O_CLOEXEC | O_NONBLOCK); if (f < 0) return -1;
	ssize_t n = read(f, o, on - 1); close(f); o[n > 0 ? n : 0] = 0; o[strcspn(o, "\n")] = 0; f_clean(o);
	size_t l = strlen(o), k = strspn(o, " "); while (l > k && o[l - 1] == ' ') o[--l] = 0;
	memmove(o, o + k, strlen(o + k) + 1); return n < 0 ? -1 : 0;
}
static long f_num(const char *fmt, const char *a, const char *b) { char p[400], t[64]; snprintf(p, sizeof p, fmt, a, b); return f_read(t, sizeof t, "%s", p) || !*t ? -1 : strtol(t, NULL, 0); }
static int f_there(const char *fmt, const char *a) { char p[400]; struct stat st; snprintf(p, sizeof p, fmt, a); return !stat(p, &st); }
static int f_cmp(const void *a, const void *b) { return strcmp(*(char *const *)a, *(char *const *)b); }
static int f_list(const char *dir, char *o[], int max)   /* a folder's names in order; the caller frees them */
{
	DIR *d = opendir(dir); struct dirent *e; int n = 0; while (d && n < max && (e = readdir(d))) if (e->d_name[0] != '.' && strspn(e->d_name, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_.!:@") == strlen(e->d_name) && (o[n] = strdup(e->d_name))) n++;
	if (d) closedir(d);
	qsort(o, (size_t)n, sizeof *o, f_cmp); return n;
}

/* ------------------------------------------------------------------ the network */
typedef struct { int idx[2]; uint32_t met[2]; } defr;   /* the adapter of the default way out, IPv4 and IPv6 */
static int f_routes(int fam, defr *d)
{
	static char b[32768]; int s = socket(AF_NETLINK, SOCK_RAW | SOCK_CLOEXEC, NETLINK_ROUTE), six = fam == AF_INET6, done = 0; if (s < 0) return -1;
	struct timeval tv = { 1, 0 }; setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv);
	struct { struct nlmsghdr h; struct rtmsg r; } q = { { sizeof q, RTM_GETROUTE, NLM_F_REQUEST | NLM_F_DUMP, 1, 0 }, { .rtm_family = (unsigned char)fam } };
	if (send(s, &q, sizeof q, 0) < 0) { close(s); return -1; }
	while (!done) {
		ssize_t n = recv(s, b, sizeof b, 0); if (n <= 0) break; size_t left = (size_t)n;
		for (struct nlmsghdr *h = (struct nlmsghdr *)b; NLMSG_OK(h, left); h = NLMSG_NEXT(h, left)) {
			if (h->nlmsg_type == NLMSG_DONE || h->nlmsg_type == NLMSG_ERROR) { done = 1; break; }
			struct rtmsg *r = NLMSG_DATA(h); if (h->nlmsg_type != RTM_NEWROUTE || h->nlmsg_len < NLMSG_LENGTH(sizeof *r) || r->rtm_dst_len || r->rtm_type != RTN_UNICAST || r->rtm_table == RT_TABLE_LOCAL) continue;
			int l = (int)RTM_PAYLOAD(h), oif = 0; uint32_t met = 0;
			for (struct rtattr *a = RTM_RTA(r); RTA_OK(a, l); a = RTA_NEXT(a, l)) {
				if (a->rta_type == RTA_OIF && RTA_PAYLOAD(a) >= 4) memcpy(&oif, RTA_DATA(a), 4);
				if (a->rta_type == RTA_PRIORITY && RTA_PAYLOAD(a) >= 4) memcpy(&met, RTA_DATA(a), 4);
				if (a->rta_type == RTA_MULTIPATH && RTA_PAYLOAD(a) >= sizeof(struct rtnexthop) && !oif) oif = ((struct rtnexthop *)RTA_DATA(a))->rtnh_ifindex;
			}
			if (oif > 1 && (!d->idx[six] || met < d->met[six])) { d->idx[six] = oif; d->met[six] = met; }   /* (1 is the computer itself) */
		}
	}
	close(s); return 0;
}
#define NM "/org/freedesktop/NetworkManager"
static void f_net(wb *w)
{
	char *n[SF_EACH]; int c = f_list(SF_SYS "/class/net", n, SF_EACH); defr d = {0}; f_routes(AF_INET, &d); f_routes(AF_INET6, &d);
	wb dev = {0}, devs = {0}, acts = {0}; int prim = d.idx[0] ? d.idx[0] : d.idx[1], up = 0, wl = 0; const char *ptype = "";
	for (int i = 0; i < c; i++) {
		char t[200], mac[80], dr[300] = "", p[400]; long idx = f_num(SF_SYS "/class/net/%s/%s", n[i], "ifindex"), type = f_num(SF_SYS "/class/net/%s/%s", n[i], "type"), fl = f_num(SF_SYS "/class/net/%s/%s", n[i], "flags"); int def = idx == d.idx[0] || idx == d.idx[1];
		if (idx <= 1 || type == 772 || (!def && !f_there(SF_SYS "/class/net/%s/device", n[i]))) continue;   /* (772: the computer itself; the others: not a real adapter, and nothing goes out by it) */
		int wifi = f_there(SF_SYS "/class/net/%s/wireless", n[i]) || f_there(SF_SYS "/class/net/%s/phy80211", n[i]), eth = !wifi && type == 1; long mtu = f_num(SF_SYS "/class/net/%s/%s", n[i], "mtu"), sp = f_num(SF_SYS "/class/net/%s/%s", n[i], "speed");
		f_read(t, sizeof t, SF_SYS "/class/net/%s/operstate", n[i]); int on = !strcmp(t, "up") || (!strcmp(t, "unknown") && fl > 0 && fl & IFF_UP);
		f_read(mac, sizeof mac, SF_SYS "/class/net/%s/address", n[i]); for (char *q = mac; *q; q++) *q = (char)toupper((unsigned char)*q);
		snprintf(p, sizeof p, SF_SYS "/class/net/%s/device/driver", n[i]); ssize_t g = readlink(p, dr, sizeof dr - 1); dr[g > 0 ? g : 0] = 0; char *b = strrchr(dr, '/'); b = b ? b + 1 : dr; f_clean(b);
		const char *ct = wifi ? "802-11-wireless" : eth ? "802-3-ethernet" : type == 65534 ? "tun" : "generic"; if (idx == prim) ptype = ct; up |= on; wl |= wifi && fl > 0 && fl & IFF_UP;
		w_txt(&devs, "%s" NM "/Devices/%ld", devs.n ? "\x1f" : "", idx); if (on) w_txt(&acts, "%s" NM "/ActiveConnection/%ld", acts.n ? "\x1f" : "", idx);
		f_line(&dev, "O\t" NM "/Devices/%ld", idx); f_line(&dev, "I\t" NMN ".Device");
		f_line(&dev, "P\tInterface\ts\t%s", n[i]); f_line(&dev, "P\tIpInterface\ts\t%s", on ? n[i] : ""); f_line(&dev, "P\tUdi\ts\t/sys/class/net/%s", n[i]); f_line(&dev, "P\tDriver\ts\t%s", b); f_line(&dev, "P\tHwAddress\ts\t%s", mac);
		f_line(&dev, "P\tDeviceType\tu\t%d", wifi ? 2 : eth ? 1 : type == 65534 ? 16 : 14); f_line(&dev, "P\tState\tu\t%d", on ? 100 : eth ? 20 : 30); f_line(&dev, "P\tStateReason\t(uu)\t%d\x1f""0", on ? 100 : eth ? 20 : 30); f_line(&dev, "P\tManaged\tb\t1"); f_line(&dev, "P\tReal\tb\t1"); f_line(&dev, "P\tAutoconnect\tb\t1");
		f_line(&dev, "P\tMtu\tu\t%ld", mtu > 0 ? mtu : 0); f_line(&dev, "P\tIp4Config\to\t/"); f_line(&dev, "P\tIp6Config\to\t/"); f_line(&dev, "P\tAvailableConnections\tao\t"); f_line(&dev, "P\tMetered\tu\t0");
		if (on) f_line(&dev, "P\tActiveConnection\to\t" NM "/ActiveConnection/%ld", idx); else f_line(&dev, "P\tActiveConnection\to\t/");
		if (eth) { f_line(&dev, "I\t" NMN ".Device.Wired"); f_line(&dev, "P\tHwAddress\ts\t%s", mac); f_line(&dev, "P\tCarrier\tb\t%d", on); f_line(&dev, "P\tSpeed\tu\t%ld", sp > 0 ? sp : 0); }
		if (wifi) { f_line(&dev, "I\t" NMN ".Device.Wireless"); f_line(&dev, "P\tHwAddress\ts\t%s", mac); f_line(&dev, "P\tMode\tu\t2"); f_line(&dev, "P\tAccessPoints\tao\t"); f_line(&dev, "P\tActiveAccessPoint\to\t/"); f_line(&dev, "P\tWirelessCapabilities\tu\t0"); }
		if (on) {
			f_line(&dev, "O\t" NM "/ActiveConnection/%ld", idx); f_line(&dev, "I\t" NMN ".Connection.Active");
			f_line(&dev, "P\tId\ts\t%s", n[i]); f_line(&dev, "P\tUuid\ts\t00000000-0000-4000-8000-%012lx", idx); f_line(&dev, "P\tType\ts\t%s", ct); f_line(&dev, "P\tState\tu\t2"); f_line(&dev, "P\tConnection\to\t/"); f_line(&dev, "P\tSpecificObject\to\t/");
			f_line(&dev, "P\tDevices\tao\t" NM "/Devices/%ld", idx); f_line(&dev, "P\tDefault\tb\t%d", idx == d.idx[0]); f_line(&dev, "P\tDefault6\tb\t%d", idx == d.idx[1]); f_line(&dev, "P\tVpn\tb\t0"); f_line(&dev, "P\tIp4Config\to\t/"); f_line(&dev, "P\tIp6Config\to\t/");
		}
	}
	for (int i = 0; i < c; i++) free(n[i]);
	/* (a way out is "full": the same rule by which GLib tells programs "online" where there is no NetworkManager, so none is told otherwise than before) */
	const char *ds = devs.n ? (char *)devs.b : "", *as = acts.n ? (char *)acts.b : "";
	f_line(w, "S\t" NMN "\t/org/freedesktop"); f_line(w, "O\t" NM); f_line(w, "I\t" NMN);
	f_line(w, "P\tVersion\ts\t1.52.1"); f_line(w, "P\tState\tu\t%d", prim ? 70 : up ? 50 : 20); f_line(w, "P\tConnectivity\tu\t%d", prim ? 4 : 1); f_line(w, "P\tConnectivityCheckAvailable\tb\t0"); f_line(w, "P\tConnectivityCheckEnabled\tb\t0");
	f_line(w, "P\tNetworkingEnabled\tb\t1"); f_line(w, "P\tWirelessEnabled\tb\t%d", wl); f_line(w, "P\tWirelessHardwareEnabled\tb\t1"); f_line(w, "P\tStartup\tb\t0"); f_line(w, "P\tMetered\tu\t0");
	f_line(w, "P\tDevices\tao\t%s", ds); f_line(w, "P\tAllDevices\tao\t%s", ds); f_line(w, "P\tActiveConnections\tao\t%s", as); f_line(w, "P\tActivatingConnection\to\t/"); f_line(w, "P\tPrimaryConnectionType\ts\t%s", ptype);
	char pc[100] = "/"; if (*ptype) { snprintf(pc, sizeof pc, NM "/ActiveConnection/%d", prim); char k[120]; snprintf(k, sizeof k, "%s\x1f", pc); char all[4000]; snprintf(all, sizeof all, "%s\x1f", as); if (!strstr(all, k)) strcpy(pc, "/"); }
	f_line(w, "P\tPrimaryConnection\to\t%s", pc);
	if (dev.n && w->n + dev.n < SF_MAX) w_raw(w, dev.b, dev.n);
	f_line(w, "O\t" NM "/Settings"); f_line(w, "I\t" NMN ".Settings"); f_line(w, "P\tConnections\tao\t"); f_line(w, "P\tCanModify\tb\t0");
	free(dev.b); free(devs.b); free(acts.b);
}

/* ------------------------------------------------------------------ drives */
#define UD "/org/freedesktop/UDisks2"
static void f_block(wb *w, const char *name, const char *drive, unsigned long long size, int ro, int inside, unsigned long long num)
{
	f_line(w, "O\t" UD "/block_devices/%s", name); f_line(w, "I\t" UDN ".Block"); f_line(w, "P\tDevice\tay\t/dev/%s", name); f_line(w, "P\tPreferredDevice\tay\t/dev/%s", name); f_line(w, "P\tSymlinks\taay\t");
	f_line(w, "P\tDeviceNumber\tt\t%llu", num); f_line(w, "P\tSize\tt\t%llu", size); f_line(w, "P\tReadOnly\tb\t%d", ro); f_line(w, "P\tDrive\to\t" UD "/drives/%s", drive); f_line(w, "P\tCryptoBackingDevice\to\t/"); f_line(w, "P\tMDRaid\to\t/"); f_line(w, "P\tMDRaidMember\to\t/");
	static const char *const E[] = { "Id", "IdUsage", "IdType", "IdVersion", "IdLabel", "IdUUID", "HintName", "HintIconName", "HintSymbolicIconName", NULL }; for (int i = 0; E[i]; i++) f_line(w, "P\t%s\ts\t", E[i]);   /* (what is on it is not looked at) */
	f_line(w, "P\tHintSystem\tb\t%d", inside); f_line(w, "P\tHintIgnore\tb\t0"); f_line(w, "P\tHintAuto\tb\t0"); f_line(w, "P\tHintPartitionable\tb\t1");
}
static unsigned long long f_devno(const char *dir) { char t[40]; unsigned a = 0, b = 0; f_read(t, sizeof t, "%s/dev", dir); return sscanf(t, "%u:%u", &a, &b) == 2 ? (unsigned long long)makedev(a, b) : 0; }
static void f_disks(wb *w)
{
	char *n[SF_EACH * 2]; int c = f_list(SF_BLOCK, n, SF_EACH * 2), shown = 0;
	f_line(w, "S\t" UDN "\t" UD); f_line(w, "O\t" UD "/Manager"); f_line(w, "I\t" UDN ".Manager"); f_line(w, "P\tVersion\ts\t2.10.1"); f_line(w, "P\tSupportedFilesystems\tas\t");
	for (int i = 0; i < c; i++) {
		char dir[300], ven[100], mod[200], l[500] = "", sz[40], *pn[SF_EACH]; snprintf(dir, sizeof dir, SF_BLOCK "/%s", n[i]);
		if (!f_there(SF_BLOCK "/%s/device", n[i]) || shown >= SF_EACH || strspn(n[i], "abcdefghijklmnopqrstuvwxyz0123456789") != strlen(n[i])) continue;   /* (loop, zram, dm: no drive) */
		f_read(ven, sizeof ven, "%s/device/vendor", dir); if (!strncmp(ven, "0x", 2)) *ven = 0; f_read(mod, sizeof mod, "%s/device/model", dir); if (!*mod) f_read(mod, sizeof mod, "%s/device/name", dir);
		f_read(sz, sizeof sz, "%s/size", dir); unsigned long long size = strtoull(sz, NULL, 10) * 512; int rem = f_num("%s/%s", dir, "removable") == 1, ro = f_num("%s/%s", dir, "ro") == 1, rot = f_num("%s/%s", dir, "queue/rotational") == 1;
		ssize_t g = readlink(dir, l, sizeof l - 1); l[g > 0 ? g : 0] = 0; int usb = !!strstr(l, "/usb"), mmc = !strncmp(n[i], "mmcblk", 6), cd = !strncmp(n[i], "sr", 2), ext = usb || (mmc && rem); shown++;
		f_line(w, "O\t" UD "/drives/%s", n[i]); f_line(w, "I\t" UDN ".Drive"); f_line(w, "P\tVendor\ts\t%s", ven); f_line(w, "P\tModel\ts\t%s", mod); f_line(w, "P\tRevision\ts\t"); f_line(w, "P\tSerial\ts\t"); f_line(w, "P\tWWN\ts\t"); f_line(w, "P\tId\ts\t"); f_line(w, "P\tSize\tt\t%llu", size);
		f_line(w, "P\tConnectionBus\ts\t%s", usb ? "usb" : mmc ? "sdio" : ""); f_line(w, "P\tRemovable\tb\t%d", ext); f_line(w, "P\tMediaRemovable\tb\t%d", rem || cd); f_line(w, "P\tMediaAvailable\tb\t%d", size > 0); f_line(w, "P\tEjectable\tb\t%d", rem || cd); f_line(w, "P\tCanPowerOff\tb\t0");
		f_line(w, "P\tOptical\tb\t%d", cd); f_line(w, "P\tRotationRate\ti\t%d", rot && !cd ? -1 : 0); f_line(w, "P\tMedia\ts\t"); f_line(w, "P\tMediaCompatibility\tas\t%s", cd ? "optical" : ""); f_line(w, "P\tSeat\ts\tseat0"); f_line(w, "P\tSortKey\ts\t%s", n[i]);
		f_block(w, n[i], n[i], size, ro, !ext && !cd, f_devno(dir));
		int k = f_list(dir, pn, SF_EACH), part = 0; for (int j = 0; j < k; j++) { char p[400]; snprintf(p, sizeof p, "%s/%s/partition", dir, pn[j]); part |= !access(p, F_OK); }
		if (part) { f_line(w, "I\t" UDN ".PartitionTable"); f_line(w, "P\tType\ts\t"); wb q = {0}; for (int j = 0; j < k; j++) { char p[400]; snprintf(p, sizeof p, "%s/%s/partition", dir, pn[j]); if (!access(p, F_OK) && strspn(pn[j], "abcdefghijklmnopqrstuvwxyz0123456789") == strlen(pn[j])) w_txt(&q, "%s" UD "/block_devices/%s", q.n ? "\x1f" : "", pn[j]); } f_line(w, "P\tPartitions\tao\t%s", q.n ? (char *)q.b : ""); free(q.b); }
		for (int j = 0; j < k; j++) {
			char p[400]; snprintf(p, sizeof p, "%s/%s", dir, pn[j]); long no = f_num("%s/%s", p, "partition"); if (no > 0 && strspn(pn[j], "abcdefghijklmnopqrstuvwxyz0123456789") == strlen(pn[j])) {
				char st[40]; f_read(sz, sizeof sz, "%s/size", p); f_read(st, sizeof st, "%s/start", p); unsigned long long ps = strtoull(sz, NULL, 10) * 512;
				f_block(w, pn[j], n[i], ps, ro, !ext && !cd, f_devno(p)); f_line(w, "I\t" UDN ".Partition"); f_line(w, "P\tNumber\tu\t%ld", no); f_line(w, "P\tOffset\tt\t%llu", strtoull(st, NULL, 10) * 512); f_line(w, "P\tSize\tt\t%llu", ps);
				f_line(w, "P\tTable\to\t" UD "/block_devices/%s", n[i]); f_line(w, "P\tType\ts\t"); f_line(w, "P\tName\ts\t"); f_line(w, "P\tUUID\ts\t"); f_line(w, "P\tFlags\tt\t0"); f_line(w, "P\tIsContainer\tb\t0"); f_line(w, "P\tIsContained\tb\t0");
			}
			free(pn[j]);
		}
	}
	for (int i = 0; i < c; i++) free(n[i]);
}

/* ------------------------------------------------------------------ the session: the account's own, as Debian's 1000. What is not known here (a
   locked screen, sleep) is not said */
static void f_login(wb *w)
{
#define LG "/org/freedesktop/login1"
	static const char *const L[] = { "S\t" LGN "\t", "O\t" LG, "I\t" LGN ".Manager", "P\tNCurrentSessions\tt\t1", "P\tNCurrentInhibitors\tt\t0", "P\tBlockInhibited\ts\t", "P\tDelayInhibited\ts\t", "P\tPreparingForShutdown\tb\t0", "P\tPreparingForSleep\tb\t0",
		"O\t" LG "/session/_31", "I\t" LGN ".Session", "P\tId\ts\t1", "P\tName\ts\trudolf", "P\tUser\t(uo)\t1000\x1f" LG "/user/_1000", "P\tSeat\t(so)\tseat0\x1f" LG "/seat/seat0", "P\tActive\tb\t1", "P\tState\ts\tactive", "P\tType\ts\tx11", "P\tClass\ts\tuser",
		"P\tRemote\tb\t0", "P\tDisplay\ts\t:0", "P\tDesktop\ts\tRudolf", "P\tService\ts\t", "P\tTTY\ts\t",
		"O\t" LG "/user/_1000", "I\t" LGN ".User", "P\tUID\tu\t1000", "P\tGID\tu\t1000", "P\tName\ts\trudolf", "P\tState\ts\tactive", "P\tRuntimePath\ts\t/run/user/1000", "P\tDisplay\t(so)\t1\x1f" LG "/session/_31", "P\tSessions\ta(so)\t1\x1f" LG "/session/_31",
		"O\t" LG "/seat/seat0", "I\t" LGN ".Seat", "P\tId\ts\tseat0", "P\tActiveSession\t(so)\t1\x1f" LG "/session/_31", "P\tCanGraphical\tb\t1", "P\tCanTTY\tb\t0", "P\tSessions\ta(so)\t1\x1f" LG "/session/_31", NULL };
	for (int i = 0; L[i]; i++) f_line(w, "%s", L[i]);
}

/* ------------------------------------------------------------------ Bluetooth: BlueZ's own list, over Rudolf OS's bus. Three things are ever said
   there: who we are (Hello), what we wait for, and GetManagedObjects, which changes nothing */
static int bt = -1; static unsigned char *btb; static size_t btn; static uint32_t bts;
static void bt_close(void) { if (bt >= 0) close(bt); bt = -1; free(btb); btb = NULL; btn = 0; }
static int bt_say(const char *iface, const char *path, const char *dest, const char *member, const char *arg)
{
	wb m = {0}, b = {0}; if (arg) w_str(&b, arg); w_msg(&m, 1, 2, ++bts, 0, path, iface, member, NULL, dest, NULL, arg ? "s" : "", &b); ssize_t g = send(bt, m.b, m.n, MSG_NOSIGNAL); int bad = g != (ssize_t)m.n; free(m.b); free(b.b); return bad ? -1 : 0;
}
/* more of what BlueZ and the bus say, until END: 1 something came, 0 nothing in that time, -1 they are gone */
static int bt_more(long long end)
{
	for (;;) {
		long long l = end - sb_ms(); struct pollfd p = { bt, POLLIN, 0 }; int g = poll(&p, 1, l > 0 ? (int)l : 0); if (g < 0 && errno == EINTR) continue; if (g <= 0) return g;
		if (btn > 4 * SF_MAX) return -1;
		btb = xrealloc(btb, btn + 65536); ssize_t n = recv(bt, btb + btn, 65536, MSG_DONTWAIT); if (n < 0 && (errno == EAGAIN || errno == EINTR)) continue; if (n <= 0) return -1; btn += (size_t)n; return 1;
	}
}
/* the whole messages that have come, each given up; the answer to SERIAL is left at the front, its length returned. 0 not there, -1 not D-Bus */
static long bt_next(uint32_t serial, int *news)
{
	for (;;) {
		long l = m_len(btb, btn); if (l <= 0 || (size_t)l > btn) return l < 0 ? -1 : 0;
		dmsg m; if (m_read(&m, btb, (size_t)l)) return -1;
		if (serial && (m.type == 2 || m.type == 3) && m.reply == serial) return l;
		if (m.type == 4) *news = 1;
		memmove(btb, btb + l, btn - (size_t)l); btn -= (size_t)l;
	}
}
static void bt_done(long l) { memmove(btb, btb + l, btn - (size_t)l); btn -= (size_t)l; }
static int bt_open(void)
{
	struct sockaddr_un a = { .sun_family = AF_UNIX }; snprintf(a.sun_path, sizeof a.sun_path, "%s", SF_BUS); bts = 0;
	if ((bt = socket(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0)) < 0) return -1;
	if (connect(bt, (struct sockaddr *)&a, sizeof a)) { bt_close(); return -1; }
	char id[40], hx[90] = ""; snprintf(id, sizeof id, "%u", (unsigned)getuid()); for (char *p = id; *p; p++) snprintf(hx + strlen(hx), 3, "%02x", (unsigned char)*p);
	char t[160]; int n = snprintf(t, sizeof t, "%cAUTH EXTERNAL %s\r\n", 0, hx); long long end = sb_ms() + SF_BTMS; if (send(bt, t, (size_t)n, MSG_NOSIGNAL) != n) { bt_close(); return -1; }
	while (!btb || !memmem(btb, btn, "\r\n", 2)) if (bt_more(end) <= 0) { bt_close(); return -1; }
	if (btn < 3 || memcmp(btb, "OK ", 3) || send(bt, "BEGIN\r\n", 7, MSG_NOSIGNAL) != 7) { bt_close(); return -1; }
	btn = 0;
	if (bt_say(BUS, "/org/freedesktop/DBus", BUS, "Hello", NULL) || bt_say(BUS, "/org/freedesktop/DBus", BUS, "AddMatch", "type='signal',sender='" BZN "'") ||
	    bt_say(BUS, "/org/freedesktop/DBus", BUS, "AddMatch", "type='signal',sender='" BUS "',member='NameOwnerChanged',arg0='" BZN "'")) { bt_close(); return -1; }
	return 0;
}
/* what is told of an adapter and of a paired device, and as what kind */
static const struct { const char *iface, *prop, *sig; } BTP[] = {
	{ "org.bluez.Adapter1", "Address", "s" }, { "org.bluez.Adapter1", "AddressType", "s" }, { "org.bluez.Adapter1", "Name", "s" }, { "org.bluez.Adapter1", "Alias", "s" }, { "org.bluez.Adapter1", "Class", "u" }, { "org.bluez.Adapter1", "Powered", "b" },
	{ "org.bluez.Adapter1", "Discoverable", "b" }, { "org.bluez.Adapter1", "Pairable", "b" }, { "org.bluez.Adapter1", "Discovering", "b" }, { "org.bluez.Adapter1", "UUIDs", "as" }, { "org.bluez.Adapter1", "Modalias", "s" },
	{ "org.bluez.Device1", "Address", "s" }, { "org.bluez.Device1", "AddressType", "s" }, { "org.bluez.Device1", "Name", "s" }, { "org.bluez.Device1", "Alias", "s" }, { "org.bluez.Device1", "Class", "u" }, { "org.bluez.Device1", "Appearance", "q" }, { "org.bluez.Device1", "Icon", "s" },
	{ "org.bluez.Device1", "Paired", "b" }, { "org.bluez.Device1", "Bonded", "b" }, { "org.bluez.Device1", "Trusted", "b" }, { "org.bluez.Device1", "Blocked", "b" }, { "org.bluez.Device1", "Connected", "b" }, { "org.bluez.Device1", "LegacyPairing", "b" }, { "org.bluez.Device1", "ServicesResolved", "b" },
	{ "org.bluez.Device1", "UUIDs", "as" }, { "org.bluez.Device1", "Modalias", "s" }, { "org.bluez.Device1", "Adapter", "o" }, { "org.bluez.Battery1", "Percentage", "y" }, { NULL, NULL, NULL } };
static int bt_path(const char *p) { return !strncmp(p, "/org/bluez/", 11) && p[strlen(p) - 1] != '/' && !strstr(p, "//") && strlen(p) < 200 && strspn(p, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_/") == strlen(p); }
/* one value of a kind above, as a line's; -1 when it is not to be had */
static int bt_val(rd *r, const char *sig, char *o, size_t on)
{
	size_t l = 0; *o = 0;
	if (*sig == 's' || *sig == 'o') { const char *s = r_str(r); if (!s) return -1; snprintf(o, on, "%s", s); if (*sig == 'o' && !bt_path(o)) return -1; f_clean(o); return 0; }
	if (*sig == 'a') {
		uint32_t n = r_u32(r); size_t end = r->p + n; if (r->bad || end > r->n) { r->bad = 1; return -1; }
		while (r->p < end && !r->bad) { const char *s = r_str(r); if (!s) return -1; if (!*s || l + strlen(s) + 2 > on) continue; if (l) o[l++] = VS; snprintf(o + l, on - l, "%s", s); f_clean(o + l); l += strlen(o + l); }
		return 0;
	}
	if (*sig == 'y') snprintf(o, on, "%u", r_u8(r)); else if (*sig == 'q') { r_align(r, 2); const unsigned char *p = r_take(r, 2); snprintf(o, on, "%u", !p ? 0 : r->le ? p[0] | p[1] << 8 : p[1] | p[0] << 8); } else snprintf(o, on, "%u", r_u32(r));
	return r->bad ? -1 : 0;
}
/* BlueZ's list, a{oa{sa{sv}}}, as lines: what is in BTP, of adapters and of devices that are paired. -1: it was not one */
static int f_bluez(wb *w, rd *r)
{
	uint32_t n = r_u32(r); r_align(r, 8); size_t end = r->p + n; if (r->bad || end > r->n) return -1;
	int shown = 0; wb o = {0};
	while (r->p < end && !r->bad) {
		r_align(r, 8); const char *path = r_str(r); uint32_t il = r_u32(r); r_align(r, 8); size_t ie = r->p + il; if (r->bad || ie > end) { r->bad = 1; break; }
		int good = bt_path(path), keep = 0; o.n = 0; f_line(&o, "O\t%s", good ? path : "/");
		while (r->p < ie && !r->bad) {
			r_align(r, 8); const char *iface = r_str(r); uint32_t pl = r_u32(r); r_align(r, 8); size_t pe = r->p + pl; if (r->bad || pe > ie) { r->bad = 1; break; }
			int known = 0; for (int i = 0; BTP[i].iface; i++) known |= !strcmp(BTP[i].iface, iface);
			if (!strcmp(iface, "org.bluez.Adapter1")) keep = 1;
			if (known) f_line(&o, "I\t%s", iface);
			while (r->p < pe && !r->bad) {
				r_align(r, 8); const char *k = r_str(r), *s = r_sig(r); if (!k || !s) break;
				int i = 0; while (BTP[i].iface && (strcmp(BTP[i].iface, iface) || strcmp(BTP[i].prop, k) || strcmp(BTP[i].sig, s))) i++;
				char v[2600]; if (!BTP[i].iface) { if (sig_one(s, 0) != strlen(s)) r->bad = 1; else r_skip(r, s, 0); continue; }
				if (bt_val(r, s, v, sizeof v)) continue;
				f_line(&o, "P\t%s\t%s\t%s", k, s, v); if (!strcmp(k, "Paired") && *v == '1') keep = 1;
			}
		}
		if (good && keep && !r->bad && shown < SF_EACH && w->n + o.n < SF_MAX) { w_raw(w, o.b, o.n); shown++; }
	}
	free(o.b); return r->bad ? -1 : 0;
}
static void f_bt(wb *w, int *news)
{
	int opened = 0, r = 0; char *n[2]; int c = f_list(SF_BT, n, 2); for (int i = 0; i < c; i++) free(n[i]);
	if (!c) { bt_close(); return; }   /* (no adapter: BlueZ is not asked) */
	if (bt < 0) { if (bt_open()) return; opened = 1; }
	if (bt_say("org.freedesktop.DBus.ObjectManager", "/", BZN, "GetManagedObjects", NULL)) { bt_close(); if (opened || bt_open() || bt_say("org.freedesktop.DBus.ObjectManager", "/", BZN, "GetManagedObjects", NULL)) { bt_close(); return; } }
	uint32_t want = bts; long l; long long end = sb_ms() + SF_BTMS;
	while (!(l = bt_next(want, news)) && (r = bt_more(end)) > 0) {}
	if (l <= 0) { bt_close(); return; }
	dmsg m; size_t at = w->n; if (!m_read(&m, btb, (size_t)l) && m.type == 2 && !strcmp(m.sig, "a{oa{sa{sv}}}")) { rd q = { m.body, m.blen, 0, m.le, 0 }; f_line(w, "S\t" BZN "\t/"); if (f_bluez(w, &q)) w->n = at; }
	bt_done(l);
}

/* ------------------------------------------------------------------ the process */
static const int GATHER_CALLS[] = { SYS_read, SYS_recvfrom, SYS_sendto, SYS_write, SYS_close, SYS_openat, SYS_readlinkat, SYS_newfstatat, SYS_fstat, SYS_faccessat, SYS_getdents64, SYS_lseek, SYS_socket, SYS_connect, SYS_bind, SYS_setsockopt,
	SYS_getuid, SYS_ppoll, SYS_clock_gettime, SYS_brk, SYS_mmap, SYS_munmap, SYS_mremap, SYS_madvise, SYS_rt_sigreturn, SYS_restart_syscall, SYS_exit, SYS_exit_group, SYS_futex, SYS_fcntl,
#ifdef SYS_poll
	SYS_poll, SYS_open, SYS_stat, SYS_lstat, SYS_access, SYS_readlink,
#endif
};
static int gather_walls(void)
{
	static const struct cf_rule R[] = { { SF_SYS, CF_R }, { SF_BLOCK, CF_R }, { SF_BT, CF_R } }; struct rlimit z = { 0, 0 }, d = { 64 << 20, 64 << 20 }; setrlimit(RLIMIT_CORE, &z); setrlimit(RLIMIT_DATA, &d);
	if (setgroups(0, NULL) || cf_caps(0)) return -1;
	prctl(PR_SET_DUMPABLE, 0); if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) return -1;
	if (cf_landlock(R, 3, "", CF_SCOPE_ABSTRACT | CF_SCOPE_SIGNAL, 1, NULL) < 0) return -1;
	return cf_seccomp(GATHER_CALLS, (int)(sizeof GATHER_CALLS / sizeof *GATHER_CALLS), NULL, 0, 1, CF_ON);
}
static int nl_watch(int proto, unsigned groups)
{
	int s = socket(AF_NETLINK, SOCK_RAW | SOCK_CLOEXEC | SOCK_NONBLOCK, proto); struct sockaddr_nl a = { .nl_family = AF_NETLINK, .nl_groups = groups }; if (s >= 0 && bind(s, (struct sockaddr *)&a, sizeof a)) { close(s); s = -1; } return s;
}
/* what a watched socket has to say is only that something changed: 1. Uevents: the kernel's own, of drives and Bluetooth adapters */
static int nl_drain(int s, int uevent)
{
	static char b[8192]; int yes = 0;
	for (;;) {
		struct sockaddr_nl a; socklen_t al = sizeof a; ssize_t n = recvfrom(s, b, sizeof b - 1, MSG_DONTWAIT, (struct sockaddr *)&a, &al); if (n < 0) { if (errno == EINTR) continue; return yes || errno == ENOBUFS; }
		if (al < sizeof a || a.nl_pid) continue;
		if (!uevent) { yes = 1; continue; }
		b[n] = 0; for (char *p = b; p < b + n; p += strlen(p) + 1) if (!strcmp(p, "SUBSYSTEM=block") || !strcmp(p, "SUBSYSTEM=bluetooth")) yes = 1;
	}
}
static int gather(int out)
{
	if (gather_walls()) { fprintf(stderr, "rudolf-sysbus: the gatherer could not be confined (%s)\n", strerror(errno)); return 1; }
	int net = -1, dev = -1, active = 0, news = 0; uint32_t g = 0; long long due = 0, last = 0; wb was = {0}, w = {0};
	for (;;) {
		int first = 0, wait = -1; if (due) { long long l = due - sb_ms(); wait = l > 0 ? (int)l : 0; }
		struct pollfd p[4] = { { out, POLLIN, 0 }, { net, POLLIN, 0 }, { dev, POLLIN, 0 }, { bt, POLLIN, 0 } };
		if (poll(p, 4, wait) < 0) { if (errno == EINTR) continue; return 1; }
		if (p[0].revents) {
			char c; if (recv(out, &c, 1, 0) != 1) return 0;
			g++; active = first = c == 'A'; if (!active) { if (net >= 0) close(net); if (dev >= 0) close(dev); net = dev = -1; bt_close(); due = 0; continue; }
			if (net < 0) net = nl_watch(NETLINK_ROUTE, RTMGRP_LINK | RTMGRP_IPV4_ROUTE | RTMGRP_IPV6_ROUTE); if (dev < 0) dev = nl_watch(NETLINK_KOBJECT_UEVENT, 1);   /* (before the list is made: a change meanwhile is seen) */
		}
		if (!active) continue;
		if (net >= 0 && p[1].revents && p[1].fd == net) news |= nl_drain(net, 0);
		if (dev >= 0 && p[2].revents && p[2].fd == dev) news |= nl_drain(dev, 1);
		if (bt >= 0 && p[3].revents && p[3].fd == bt) { if (bt_more(0) < 0 || bt_next(0, &news) < 0) { bt_close(); news = 1; } }
		long long now = sb_ms(); if (news) { long long d = now + SF_SETTLE < last + SF_APART ? last + SF_APART : now + SF_SETTLE; if (!due || d < due) due = d; news = 0; }
		if (!first && (!due || now < due)) continue;
		w.n = 0; f_login(&w); f_net(&w); f_disks(&w); f_bt(&w, &news); last = sb_ms(); due = 0;
		if (bt < 0 && f_there(SF_BT "/%s", "hci0")) due = last + SF_BTRETRY;
		if (first || w.n != was.n || memcmp(w.b, was.b, w.n)) {
			uint32_t h[2] = { (uint32_t)w.n, g }; if (send(out, h, sizeof h, MSG_NOSIGNAL) != (ssize_t)sizeof h) return 0;
			for (size_t o = 0; o < w.n;) { ssize_t k = send(out, w.b + o, w.n - o, MSG_NOSIGNAL); if (k <= 0) return 0; o += (size_t)k; }
			was.n = 0; w_raw(&was, w.b, w.n);
		}
	}
}
#endif
