/* (included by rudolf-rootd.c, and by the host test's probe: iso/qt/host/fixtures/confineprobe.c) 1.6.1
 * (docs/plan-1.6.1.md Part 20): each helper's capabilities and the system calls no helper makes. */
#define CB(c) (1ULL << (c))
static const struct { const char *name; uint64_t keep; } HELPER_CAPS[] = {
	/* the drives: mount and unmount, whole disks partitioned and written (install, sticks), files owned and given
	   their modes, the firmware's boot entries (efivars: their immutable flag), loop devices, the scripts' su */
	{ "drives", CB(CAP_CHOWN) | CB(CAP_DAC_OVERRIDE) | CB(CAP_DAC_READ_SEARCH) | CB(CAP_FOWNER) | CB(CAP_FSETID) | CB(CAP_KILL)
	  | CB(CAP_SETUID) | CB(CAP_SETGID) | CB(CAP_SYS_ADMIN) | CB(CAP_SYS_RESOURCE) | CB(CAP_LINUX_IMMUTABLE) | CB(CAP_MKNOD)
	  | CB(CAP_SYS_CHROOT) },
	/* the updates: a release's files on RUDOLFDATA and the ESP, its layer mounted to read its keys */
	{ "updates", CB(CAP_CHOWN) | CB(CAP_DAC_OVERRIDE) | CB(CAP_DAC_READ_SEARCH) | CB(CAP_FOWNER) | CB(CAP_FSETID) | CB(CAP_SYS_ADMIN)
	  | CB(CAP_SYS_RESOURCE) },
	/* the accounts' Linux users (1.6.1 Part 11): /etc's users written, the accounts' folders given to their users
	   (lchown), a removed account's programs stopped, the keyring asked as the account's user (su); (1.6.5 Part 14, item 1b) the
	   port a sign-in's answer comes to, 127.0.0.1:905 (net_bind_service) */
	{ "accounts", CB(CAP_CHOWN) | CB(CAP_DAC_OVERRIDE) | CB(CAP_DAC_READ_SEARCH) | CB(CAP_FOWNER) | CB(CAP_KILL) | CB(CAP_SETUID)
	  | CB(CAP_SETGID) | CB(CAP_NET_BIND_SERVICE) },
	/* power and the clock (1.6.1 Part 11): restart and shut down (reboot(2), umount -a -r), the clock (settimeofday,
	   ntpd's adjtimex, hwclock), the wake alarm, /sys's power files and the backlight, Chromium stopped at the end */
	{ "power", CB(CAP_SYS_BOOT) | CB(CAP_SYS_TIME) | CB(CAP_SYS_ADMIN) | CB(CAP_DAC_OVERRIDE) | CB(CAP_KILL) | CB(CAP_WAKE_ALARM) },
	/* the network (1.6.1 Part 11): addresses, routes, the firewall's rules and the hotspot's NAT (ip, udhcpc, nft:
	   CAP_NET_ADMIN, CAP_NET_RAW for DHCP's raw socket, CAP_NET_BIND_SERVICE for dnsmasq's ports 53 and 67), Wi-Fi's
	   control sockets and saved networks (wpa_supplicant, root's 0600: CAP_DAC_OVERRIDE), the radios' rfkill and the
	   drivers' power saving under /sys, the hotspot's and wpa_supplicant's own processes stopped (CAP_KILL), its
	   dnsmasq run as its own user (CAP_SETUID, CAP_SETGID); no CAP_SYS_ADMIN, so no mount and no_new_privs */
	{ "network", CB(CAP_NET_ADMIN) | CB(CAP_NET_RAW) | CB(CAP_NET_BIND_SERVICE) | CB(CAP_DAC_OVERRIDE) | CB(CAP_DAC_READ_SEARCH)
	  | CB(CAP_FOWNER) | CB(CAP_CHOWN) | CB(CAP_KILL) | CB(CAP_SETUID) | CB(CAP_SETGID) },
	/* Bluetooth and Thunderbolt (1.6.1 Part 11): BlueZ asked on the system D-Bus (bluetoothctl), bluetoothd, its
	   system D-Bus and bluealsa started again when they are not running (CAP_NET_ADMIN and CAP_NET_RAW for the
	   adapter's sockets, CAP_NET_BIND_SERVICE), rfkill under /sys, the pairings in /persist/bluetooth (root's 0700:
	   CAP_DAC_OVERRIDE, CAP_DAC_READ_SEARCH, CAP_FOWNER, CAP_CHOWN), the old ones stopped (CAP_KILL), headphones set up in
	   PulseAudio as the desktop's user and D-Bus's own user (CAP_SETUID, CAP_SETGID); a Thunderbolt device's
	   "authorized" under /sys (root's file); (1.6.4 Part 28, item 1d) a game controller's player lights under
	   /sys/class/leds (root's files); no CAP_SYS_ADMIN, so no mount and no_new_privs */
	{ "devices", CB(CAP_NET_ADMIN) | CB(CAP_NET_RAW) | CB(CAP_NET_BIND_SERVICE) | CB(CAP_DAC_OVERRIDE) | CB(CAP_DAC_READ_SEARCH)
	  | CB(CAP_FOWNER) | CB(CAP_CHOWN) | CB(CAP_KILL) | CB(CAP_SETUID) | CB(CAP_SETGID) },
	/* Task Manager's End process and End process tree (1.6.1 Part 11): signals to any user's processes, nothing else */
	{ "procs", CB(CAP_KILL) },
	/* the kernel's messages (1.6.1 Part 11): dmesg where kernel.dmesg_restrict is 1, nothing else */
	{ "logs", CB(CAP_SYSLOG) },
	/* the display's settings (1.6.1 Part 11): /etc/rudolf-display, /etc/rudolf-shell and their /persist/etc copies,
	   screenctl (X as root, its settings kept), setxkbmap, rudolf-display and the desktop's browser stopped (CAP_KILL) */
	{ "screen", CB(CAP_DAC_OVERRIDE) | CB(CAP_DAC_READ_SEARCH) | CB(CAP_FOWNER) | CB(CAP_KILL) },
	/* sound (1.6.1 Part 11): hotkey and the sound script reach the desktop user's sound server as that user (su:
	   CAP_SETUID, CAP_SETGID), PulseAudio stopped and started again (CAP_KILL), /etc/asound.conf and the user's
	   runtime folder (the DAC capabilities, CAP_FOWNER, CAP_CHOWN) */
	{ "sound", CB(CAP_SETUID) | CB(CAP_SETGID) | CB(CAP_KILL) | CB(CAP_DAC_OVERRIDE) | CB(CAP_DAC_READ_SEARCH) | CB(CAP_FOWNER) | CB(CAP_CHOWN) },
	/* the VPN (1.6.2 Part 33): WireGuard's interface, its addresses, routes and rules through netlink, the kernel's
	   src_valid_mark (CAP_NET_ADMIN), the VPNs' files in /persist/etc/vpn and /etc/resolv.conf (root's: the DAC
	   capabilities, CAP_FOWNER for their modes); OpenVPN (step 3) run by it, which becomes nobody once connected
	   (CAP_SETUID, CAP_SETGID) and is stopped again (CAP_KILL); no CAP_SYS_ADMIN, so no mount and no_new_privs */
	{ "vpn", CB(CAP_NET_ADMIN) | CB(CAP_NET_RAW) | CB(CAP_DAC_OVERRIDE) | CB(CAP_DAC_READ_SEARCH) | CB(CAP_FOWNER) | CB(CAP_SETUID) | CB(CAP_SETGID) | CB(CAP_KILL) },
	/* fingerprint readers (1.6.3 Part 2): only to open the account's folder (its Linux user's) to read its key's identifier;
	   the helper drops even that before it opens the reader (rudolf-fprint.c), and needs no other: the prints are its own
	   (root's), the reader's device node is root's */
	{ "fprint", CB(CAP_DAC_READ_SEARCH) },
	/* the firmware list (1.6.3 Part 32): fwupdtool's get-devices and get-updates, read-only; the helper drops even this before
	   it runs fwupdtool (rudolf-fwupd.c), which reads root's device nodes as their owner, and writes only its own folder */
	{ "fwupd", CB(CAP_DAC_READ_SEARCH) },
	/* sharing a folder (1.6.4 Part 23): the helper checks the account's folders (its 0700 home: dac_read_search) and starts
	   Samba's smbd, which acts as the account (setuid, setgid) and listens on port 445 (net_bind_service); smbd keeps these four
	   and nothing else (rudolf-smb.c), with Landlock on its own folders and the shared ones */
	{ "smb", CB(CAP_DAC_READ_SEARCH) | CB(CAP_SETUID) | CB(CAP_SETGID) | CB(CAP_NET_BIND_SERVICE) },
	{ NULL, 0 }
};
/* the system calls of CF_HELPER_DENY a helper may still make, by name: the power helper restarts and sets the clock */
static const struct { const char *name; int nr; } HELPER_ALLOW[] = {
	{ "power", SYS_reboot }, { "power", SYS_settimeofday }, { "power", SYS_clock_settime }, { "power", SYS_clock_adjtime }, { "power", SYS_adjtimex },
	{ NULL, -1 }
};
static const int CF_HELPER_DENY[] = {
#define D(n) SYS_##n,
#ifdef SYS_kexec_load
	D(kexec_load)
#endif
#ifdef SYS_kexec_file_load
	D(kexec_file_load)
#endif
	D(bpf) D(perf_event_open) D(open_by_handle_at)
#ifdef SYS_iopl
	D(iopl) D(ioperm)
#endif
	D(acct) D(quotactl)
#ifdef SYS_quotactl_fd
	D(quotactl_fd)
#endif
	D(process_vm_writev) D(process_vm_readv) D(ptrace) D(init_module) D(finit_module) D(delete_module) D(reboot)
	D(settimeofday) D(clock_settime) D(clock_adjtime) D(adjtimex) D(swapon) D(swapoff)
#ifdef SYS_uselib
	D(uselib)
#endif
#undef D
	-1
};
/* 1.6.4 (plan Part 11, item 3: the Vivobook's confine.log in log mode, 2026-12-12 to 12-14) the same list in the 32-bit table,
   each with the call of CF_HELPER_DENY it stands for (so HELPER_ALLOW lets it through for the same helper). Without it the
   helpers' filter had no 32-bit list, and cf_bpf answers every 32-bit call of such a filter with the refusal: in log mode
   Steam's 32-bit library check (pressure-vessel's i386-linux-gnu-detect-lib) was logged for read, close, access, brk,
   mmap2, openat and statx, and "on" would have refused every 32-bit program a helper starts (Steam's, Wine's, 32-bit games).
   Numbers from the kernel's unistd_32.h (x86); 32-bit calls with no 64-bit twin here (vm86, vm86old, stime, the time64
   ones) stand for the nearest. */
#ifdef __x86_64__
static const struct { int nr32, nr; } CF_HELPER_DENY32[] = {
	{ 283, SYS_kexec_load }, { 357, SYS_bpf }, { 336, SYS_perf_event_open }, { 342, SYS_open_by_handle_at }, { 110, SYS_iopl },
	{ 101, SYS_ioperm }, { 51, SYS_acct }, { 131, SYS_quotactl },
#ifdef SYS_quotactl_fd
	{ 443, SYS_quotactl_fd },
#endif
	{ 348, SYS_process_vm_writev }, { 347, SYS_process_vm_readv }, { 26, SYS_ptrace }, { 128, SYS_init_module },
	{ 350, SYS_finit_module }, { 129, SYS_delete_module }, { 88, SYS_reboot }, { 79, SYS_settimeofday }, { 25, SYS_settimeofday },
	{ 264, SYS_clock_settime }, { 404, SYS_clock_settime }, { 343, SYS_clock_adjtime }, { 405, SYS_clock_adjtime },
	{ 124, SYS_adjtimex }, { 87, SYS_swapon }, { 115, SYS_swapoff }, { 86, SYS_uselib }, { 113, SYS_iopl }, { 166, SYS_iopl },
	{ -1, -1 }
};
#endif
