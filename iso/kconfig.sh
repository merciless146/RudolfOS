#!/bin/sh
# Rudolf OS kernel configuration on top of x86_64_defconfig
set -e
KDIR=$(cd "$(dirname "$0")" && pwd)   # (1.6.1: for the required features' list, iso/kconfig-required.txt)
cd "$1"
# 1.6.5: Rudolf OS's own changes to the kernel's source (iso/kpatches, each says why), once: a tree that has one already is left as it is.
# One that no longer fits (a newer 6.18.y) stops the build: it is looked at, not left out without a word
for KP in "$KDIR"/kpatches/*.patch; do [ -f "$KP" ] || continue
	if patch -p1 -N -s -F0 --dry-run < "$KP" >/dev/null 2>&1; then patch -p1 -N -s -F0 < "$KP"; echo "kconfig.sh: ${KP##*/} put in"
	elif patch -p1 -R -s -F0 --dry-run < "$KP" >/dev/null 2>&1; then echo "kconfig.sh: ${KP##*/} is in already"
	else echo "kconfig.sh: ${KP##*/} does not fit this kernel"; exit 1; fi
done
# ...and git is told that these files are as they should be: the kernel's own version script writes "-dirty" behind a changed tree's name, and the
# first release with a change was "6.18.71-rudolf-dirty" (r2027010105), which is no version of Linux to fetch the next time
if [ -e .git ]; then sed -n 's#^+++ b/##p' "$KDIR"/kpatches/*.patch | sort -u | while read -r KP; do git update-index --assume-unchanged -- "$KP"; done; fi
make x86_64_defconfig >/dev/null
C=scripts/config
y(){ for o in "$@"; do $C --enable $o; done; }
n(){ for o in "$@"; do $C --disable $o; done; }
m(){ for o in "$@"; do $C --module $o; done; }
mk(){ for o in "$@"; do $C --keep-case --module $o; done; }
$C --set-str LOCALVERSION "-rudolf"
$C --set-str DEFAULT_HOSTNAME "rudolf"
y MODULES MODULE_COMPRESS_NONE USER_NS
# system updates: the disc's kernel hands over to an updated kernel in a slot on RUDOLFDATA
y KEXEC KEXEC_FILE
# boot, firmware interfaces, framebuffer
y EFI EFI_STUB EFI_MIXED EFI_PARTITION MSDOS_PARTITION BLK_DEV_INITRD RD_XZ RD_GZIP
y CMDLINE_BOOL
# (1.4.4: video.brightness_switch_enabled=0: the ACPI video driver must not change the brightness by itself on the
# brightness keys, as rudolf-display does it; otherwise every press would count twice on some laptops)
$C --set-str CMDLINE "quiet loglevel=3 consoleblank=0 vt.global_cursor_default=0 video.brightness_switch_enabled=0"
$C --set-str INITRAMFS_SOURCE "$2"
# 1.6.1 (docs/plan-1.6.1.md Part 12): the kernel and its start-up image packed with zstd, not xz: unpacked about 0.5 s sooner at
# each start (an installed computer unpacks two kernels, the boot files' and the system's, at the handover), for about 1 MB more
y INITRAMFS_COMPRESSION_ZSTD KERNEL_ZSTD RD_ZSTD
y SYSFB_SIMPLEFB DRM DRM_SIMPLEDRM DRM_FBDEV_EMULATION FB FRAMEBUFFER_CONSOLE FB_VESA FB_EFI DRM_PANEL_ORIENTATION_QUIRKS FIRMWARE_EDID
n LOGO
# Intel CPU idle states (battery life on Intel N100 and similar)
y INTEL_IDLE
# CPU speed follows load on every CPU-frequency driver (the userspace governor never changes it)
n CPU_FREQ_DEFAULT_GOV_USERSPACE
y CPU_FREQ_DEFAULT_GOV_SCHEDUTIL
# GPU drivers (modules, loaded by modalias at start-up) for hardware-accelerated graphics
m DRM_I915 DRM_XE DRM_AMDGPU DRM_RADEON DRM_NOUVEAU DRM_BOCHS DRM_QXL DRM_VMWGFX DRM_GMA500 DRM_AST DRM_MGAG200
# 1.4.4: laptop hotkey drivers. On many laptops the volume and brightness keys come from the firmware (ACPI WMI
# events), not the keyboard; only these drivers turn them into key presses (the ASUS Vivobook Go's F1-F5 did nothing).
# Modules, loaded by modalias at start-up like the graphics drivers; checked below, so a missing dependency fails the
# build instead of dropping a driver without a word
HOTKEYS="ASUS_WMI ASUS_NB_WMI IDEAPAD_LAPTOP THINKPAD_ACPI HP_WMI DELL_WMI ACER_WMI"
y X86_PLATFORM_DEVICES ACPI_WMI INPUT_SPARSEKMAP NEW_LEDS LEDS_CLASS HOTPLUG_PCI ACPI_PLATFORM_PROFILE RFKILL X86_PLATFORM_DRIVERS_HP X86_PLATFORM_DRIVERS_DELL DELL_SMBIOS
m $HOTKEYS
# 1.4.4: no IPv6-in-IPv4 tunnel: its sit0 device was listed as a wired network adapter, and Rudolf OS has no use for it
n IPV6_SIT
y DRM_AMDGPU_SI DRM_AMDGPU_CIK DRM_AMD_DC DRM_NOUVEAU_SVM
# filesystems
# 1.6.1 (plan-1.6.1.md Part 12, the required features): FUSE, for Flatpak's document portal and AppImages (on in the ARM64
# kernel since 1.5.9, missing here until the list below found it)
y FUSE_FS
# 1.6.2 (docs/plan-1.6.2.md Part 31, item 1): squashfs reads zstd as well as xz, shipped in a release before any image
# changes, so every system that updates already runs a kernel that can read the zstd images that follow (it selects
# ZSTD_DECOMPRESS, built in already for the start-up image and zram)
y SQUASHFS SQUASHFS_XZ SQUASHFS_ZSTD SQUASHFS_ZLIB SQUASHFS_FILE_DIRECT ISO9660_FS JOLIET ZISOFS OVERLAY_FS EXT4_FS VFAT_FS MSDOS_FS EXFAT_FS NTFS3_FS TMPFS DEVTMPFS DEVTMPFS_MOUNT NLS_CODEPAGE_437 NLS_ISO8859_1 NLS_UTF8 FAT_DEFAULT_UTF8 UDF_FS
# 1.6.2 (docs/plan-1.6.2.md Part 35): File Explorer's network shares (Windows computers, NAS boxes): the kernel's SMB client
# (CIFS) as a module, signed as every module is (MODULE_SIG_ALL, MODULE_SIG_FORCE), loaded by the kernel itself only when a
# share is opened (the mount of type cifs asks modprobe for fs-cifs), never at start. SMB 3 by default, SMB 2.1 when asked
# for a share (rudolfd's drives helper says which); SMB 1 and SMB 2.0 never: built without the insecure legacy dialects, so
# the kernel itself refuses vers=1.0 and 2.0. No Kerberos or DFS upcalls (no cifs.upcall program), no witness, no RDMA, no
# cache, no session keys in the log; and no SMB server (ksmbd): Rudolf OS serves no share, it is a client only
SHARESM="CIFS"
SHARESN="CIFS_ALLOW_INSECURE_LEGACY CIFS_UPCALL CIFS_DFS_UPCALL CIFS_SWN_UPCALL CIFS_SMB_DIRECT CIFS_FSCACHE CIFS_ROOT CIFS_DEBUG2 CIFS_DEBUG_DUMP_KEYS CIFS_POSIX CIFS_NFSD_EXPORT SMB_SERVER"
m $SHARESM
n $SHARESN
# storage
y BLK_DEV_LOOP BLK_DEV_SR CDROM ATA SATA_AHCI ATA_PIIX ATA_GENERIC PATA_AMD PATA_OLDPIIX BLK_DEV_NVME SCSI BLK_DEV_SD USB_STORAGE USB_UAS MMC MMC_BLOCK MMC_SDHCI MMC_SDHCI_PCI MMC_SDHCI_ACPI MMC_REALTEK_PCI MISC_RTSX_PCI VIRTIO VIRTIO_PCI VIRTIO_BLK SCSI_VIRTIO VIRTIO_NET VIRTIO_INPUT
# 1.6.5 (docs/plan-1.6.5.md Part 6, item 6): BFQ for disks that turn (udev's 90-rudolf.rules gives it to them alone): each program gets its share
# of the disk in turn, so a program starts while another copies. Not by memory group: every program counts by itself
y IOSCHED_BFQ
n BFQ_GROUP_IOSCHED
# USB and input
y USB USB_PCI USB_XHCI_HCD USB_XHCI_PCI USB_EHCI_HCD USB_EHCI_PCI USB_OHCI_HCD USB_OHCI_HCD_PCI USB_UHCI_HCD HID HID_GENERIC USB_HID HID_MULTITOUCH HID_APPLE HID_LOGITECH HID_LOGITECH_DJ HID_LOGITECH_HIDPP HID_MICROSOFT I2C_HID_ACPI I2C_DESIGNWARE_CORE I2C_DESIGNWARE_PLATFORM I2C_DESIGNWARE_PCI INPUT_EVDEV INPUT_MOUSEDEV KEYBOARD_ATKBD MOUSE_PS2 SERIO_I8042 INPUT_UINPUT HIDRAW USB_HIDDEV INPUT_TOUCHSCREEN INPUT_JOYSTICK JOYSTICK_XPAD HID_SONY HID_NINTENDO HID_PLAYSTATION
y PINCTRL_INTEL PINCTRL_ALDERLAKE PINCTRL_TIGERLAKE PINCTRL_METEORLAKE PINCTRL_CANNONLAKE PINCTRL_SUNRISEPOINT PINCTRL_AMD
# laptop touchpads: Intel LPSS (the I2C controllers most Intel laptops' touchpads sit on), the GPIO controllers
# their interrupts use (PINCTRL and GPIOLIB were off in 1.1, which also disabled the pin controllers above), ELAN and Synaptics (RMI4) touchpads on I2C/SMBus, Elantech on PS/2, Apple trackpads
y PINCTRL GPIOLIB GPIO_ACPI MFD_INTEL_LPSS_PCI MFD_INTEL_LPSS_ACPI INTEL_IDMA64 I2C_DESIGNWARE_BAYTRAIL I2C_PIIX4
y PINCTRL_ICELAKE PINCTRL_JASPERLAKE PINCTRL_ELKHARTLAKE PINCTRL_LAKEFIELD PINCTRL_BROXTON PINCTRL_GEMINILAKE PINCTRL_BAYTRAIL PINCTRL_CHERRYVIEW PINCTRL_LYNXPOINT
y MOUSE_PS2_ELANTECH MOUSE_PS2_ELANTECH_SMBUS MOUSE_ELAN_I2C MOUSE_ELAN_I2C_I2C MOUSE_ELAN_I2C_SMBUS RMI4_CORE RMI4_SMB RMI4_F03 RMI4_F11 RMI4_F12 RMI4_F30
y HID_ALPS HID_ASUS HID_LENOVO HID_ELAN MOUSE_BCM5974 HID_MAGICMOUSE TOUCHSCREEN_ELAN
# sound
y SND_HDA_CODEC_REALTEK SND_HDA_CODEC_HDMI SND_HDA_CODEC_CIRRUS PINCTRL_INTEL_PLATFORM SOUND SND SND_PCI SND_HDA_INTEL SND_HDA_GENERIC SND_HDA_CODEC_REALTEK_LIB SND_HDA_CODEC_ALC269 SND_HDA_CODEC_ALC662 SND_HDA_CODEC_ALC882 SND_HDA_CODEC_ALC680 SND_HDA_CODEC_ALC260 SND_HDA_CODEC_ALC262 SND_HDA_CODEC_ALC268 SND_HDA_CODEC_ALC861 SND_HDA_CODEC_ALC861VD SND_HDA_CODEC_ALC880 SND_HDA_CODEC_ANALOG SND_HDA_CODEC_SIGMATEL SND_HDA_CODEC_VIA SND_HDA_CODEC_CONEXANT SND_HDA_CODEC_CMEDIA SND_HDA_CODEC_CA0132 SND_HDA_CODEC_HDMI_GENERIC SND_HDA_CODEC_HDMI_INTEL SND_HDA_CODEC_HDMI_ATI SND_HDA_CODEC_HDMI_NVIDIA SND_USB SND_USB_AUDIO SND_INTEL8X0 SND_ENS1370 SND_HDA_CODEC_CS420X SND_HDA_CODEC_CS8409
# network
y PACKET UNIX INET IPV6 NETDEVICES ETHERNET USB_NET_DRIVERS USB_USBNET USB_NET_CDCETHER USB_RTL8152 USB_NET_AX88179_178A WIREGUARD
# 1.6.1 (plan Part 12): the wired network cards' drivers as modules, loaded by modalias with the others after the system is up
# (rudolf-init), as the network starts then anyway (netplug): not needed to start, they were probed in the kernel's own start
# (Intel's e1000 took 0.35-0.4 s of it in QEMU) and made the kernel larger; checked below
ETHM="E1000 E1000E IGB IGC R8169 ATL1C ALX TIGON3 8139CP 8139TOO NE2K_PCI PCNET32"
m $ETHM
# 1.5.3: the Wi-Fi drivers are in WIFI and checked after olddefconfig, as a driver whose menu or dependency is
# off is dropped without a word (RT2800USB was, until the RT2X00 menu was turned on: the Vivobook's RT5370 dongle)
WIFI="CFG80211 MAC80211 IWLWIFI IWLMVM IWLDVM RTW88 RTW88_8822BE RTW88_8822CE RTW88_8821CE RTW89 RTW89_8852AE RTW89_8852BE RTW89_8852CE RTW89_8852BTE RTW89_8851BE RTW89_8922AE ATH9K ATH10K ATH10K_PCI ATH11K ATH11K_PCI MT7921E RTL8192CE RT2800USB RT2800PCI RTL8XXXU MAC80211_HWSIM RTW88_USB RTW88_8821CU RTW88_8822BU RTW88_8822CU RTW88_8821AU RTW88_8812AU RTW89_8852BU RTW89_8851BU MT7921U MT7925E MT7925U ATH9K_HTC MT7601U"
m $WIFI
# options with lower case in their names (scripts/config upper-cases names unless told not to)
mk MT76x0U MT76x2U
# 1.5.3: Ralink and MediaTek RT2800 chips (most inexpensive USB Wi-Fi dongles since about 2010, and the same chips as
# PCIe cards): the RT2X00 menu (a module, as mac80211 is), then every chip family (the RT5370's ID is behind RT2800USB_RT53XX)
RT2800="RT2800USB_RT33XX RT2800USB_RT35XX RT2800USB_RT3573 RT2800USB_RT53XX RT2800USB_RT55XX RT2800USB_UNKNOWN RT2800PCI_RT33XX RT2800PCI_RT35XX RT2800PCI_RT53XX RT2800PCI_RT3290"
m RT2X00
y $RT2800
y FW_LOADER
# webcams (1.2.8): USB Video Class cameras, built-in laptop cameras included (no firmware needed); Chromium's camera
# access (getUserMedia) then works, and Settings > Privacy > Camera decides whether pages may use it
y MEDIA_SUPPORT MEDIA_SUPPORT_FILTER MEDIA_USB_SUPPORT MEDIA_CAMERA_SUPPORT
m VIDEO_DEV USB_VIDEO_CLASS
y USB_VIDEO_CLASS_INPUT_EVDEV
# power, ACPI
y ACPI ACPI_BATTERY ACPI_AC ACPI_BUTTON ACPI_VIDEO ACPI_FAN ACPI_THERMAL BACKLIGHT_CLASS_DEVICE SUSPEND CPU_FREQ X86_INTEL_PSTATE X86_AMD_PSTATE RTC_DRV_CMOS HWMON SENSORS_CORETEMP SENSORS_K10TEMP
# 1.6.1 (plan-1.6.1.md Part 12): ACPI's Firmware Performance Data Table, so the start-up's steps can say how long the
# computer's firmware and the boot loader took before the kernel (rudolfd-boottime.inc); read-only records in sysfs
y ACPI_FPDT
# 1.6.0 (the owner's Vivobook Go, Ryzen 3 7320U): sleep on AMD laptops is the firmware's modern standby (s2idle, mem_sleep's
# only choice there), which needs AMD's power management controller driver to reach the low-power state; without it amdgpu warned
# "Power consumption will be higher as the kernel has not been compiled with CONFIG_AMD_PMC" and treated sleep as the old S3, and
# the hardware check's 10 seconds of sleep did not put the computer to sleep. AMD_PMC built in (it takes part in every suspend and
# resume, and its wake-up timer is the RTC's), AMD_PMF (the platform's power and fan modes, a module) and ACPI's sleep states;
# all checked below
AMDPMY="SUSPEND PM_SLEEP ACPI_SLEEP X86_PLATFORM_DEVICES AMD_PMC RTC_CLASS RTC_DRV_CMOS"
AMDPMM="AMD_PMF"
y $AMDPMY AMD_NB AMD_NODE
# (AMD_PMF needs the AMD secure processor's trusted apps, TEE and AMDTEE, and the sensor hub's driver)
y CRYPTO_DEV_CCP CRYPTO_DEV_SP_PSP
m CRYPTO_DEV_CCP_DD TEE AMDTEE AMD_SFH_HID $AMDPMM
# Secure Boot (1.2.2): modules are signed at build time with a key made for that build only (and thrown away),
# and unsigned ones are refused; kexec starts only kernels signed with the Rudolf OS Secure Boot key, which is
# built in as a trusted key (SB_CERT: iso/boot/sb/rudolf-sb.crt, or a test certificate for local builds); with
# Secure Boot on the start-up locks the kernel down (integrity, see initramfs/init); dm-verity checks the system layers as they are read;
# efivarfs lets the start-up read the boot menu's choice and the Secure Boot state
y MODULE_SIG MODULE_SIG_FORCE MODULE_SIG_ALL MODULE_SIG_SHA256
$C --set-str MODULE_SIG_HASH sha256
$C --set-str MODULE_SIG_KEY "certs/signing_key.pem"
y SYSTEM_TRUSTED_KEYRING SECONDARY_TRUSTED_KEYRING
$C --set-str SYSTEM_TRUSTED_KEYS "${SB_CERT:?SB_CERT: the Secure Boot certificate (PEM)}"
y KEXEC_SIG KEXEC_BZIMAGE_VERIFY_SIG SIGNED_PE_FILE_VERIFICATION
y SECURITY SECURITYFS SECURITY_LOCKDOWN_LSM SECURITY_LOCKDOWN_LSM_EARLY LOCK_DOWN_KERNEL_FORCE_NONE
# 1.5.9 (plan 15.1): Yama, so a program cannot read another's memory (the desktop's API token in the browser) by
# ptrace just because it runs as the same user: only a process's parent may (ptrace_scope 1, its default)
y SECURITY_YAMA
# 1.6.1 (docs/plan-1.6.1.md Part 20): Landlock itself. "landlock" was in the LSM list since 1.5.9, but the option was never
# on, so the kernel had none. rudolfd's narrow confinement (rudolfd-confine.inc) uses it for the folders a request may
# write: a program puts it on itself, so it needs no policy loaded at the start (AppArmor would need its profiles
# compiled and loaded by the start-up, and its own LSM); about 30 KB of kernel
y SECURITY_LANDLOCK
$C --set-str LSM "lockdown,landlock,yama"
y MD BLK_DEV_DM DM_VERITY CRYPTO_SHA256 EFIVAR_FS
# 1.6.2 (docs/plan-1.6.2.md Part 27, Bring your files): dm-crypt, for an old Windows disk's BitLocker opened read-only with
# its recovery key (cryptsetup's BITLK: AES-XTS, and AES-CBC with or without the Elephant diffuser)
y DM_CRYPT
# 1.6.1 (docs/plan-1.6.1.md Part 20): the TPM 2.0 (the computer's security chip: AMD's and Intel's firmware TPMs through
# CRB, discrete chips through TIS; QEMU's swtpm both), for the key the shared browser profile's website data is kept
# under (rudolf-webkey, sealed to Secure Boot's measurements). Built in, so /dev/tpmrm0 is there before the desktop
# starts. TCG_TPM2_HMAC off: the kernel's own use of the TPM here is its random numbers only, and the encrypted session
# it would put on each of its own commands costs time at every start; rudolf-webkey's commands are its own
y TCG_TPM TCG_TIS TCG_CRB
n TCG_TPM2_HMAC
# processor microcode (1.2.4): AMD's updates built into the kernel, so the start applies them before anything
# else runs (fixes such as SRSO's "IBPB-extending microcode not applied"). UCODE_DIR: a folder holding
# amd-ucode/ (the pinned files of firmware-extra.txt); without it the kernel has none, as before.
y MICROCODE MICROCODE_AMD MICROCODE_INTEL
if [ -n "$UCODE_DIR" ] && [ -d "$UCODE_DIR/amd-ucode" ]; then
	$C --set-str EXTRA_FIRMWARE "$(cd "$UCODE_DIR" && ls amd-ucode/microcode_amd*.bin | tr '\n' ' ' | sed 's/ $//')"
	$C --set-str EXTRA_FIRMWARE_DIR "$UCODE_DIR"
fi
# 1.4.7: memory. Compressed swap in memory (zram, zstd), memory pressure (PSI) for the memory guard in rudolfd,
# and the multi-generational LRU, whose min_ttl_ms makes the kernel end a process instead of thrashing for a minute
# when memory runs out (a 1.7 GB game tab froze a 3.4 GB laptop: there was no swap, so the kernel kept dropping and
# rereading the system's own files until the desktop's watchdog restarted the browser)
y SWAP ZSMALLOC ZRAM ZRAM_BACKEND_ZSTD CRYPTO_ZSTD PSI LRU_GEN LRU_GEN_ENABLED
n PSI_DEFAULT_DISABLED ZRAM_DEF_COMP_LZORLE ZRAM_DEF_COMP_LZO
y ZRAM_DEF_COMP_ZSTD
# 1.5.6: memory groups (cgroup v2's memory controller), so the desktop's browser keeps its memory (memory.low, set in
# /usr/lib/rudolf/memory): on the Vivobook its pages went to the swap behind Steam and Discord, and closing Steam left
# it white until the watchdog restarted it. x86_64_defconfig leaves it off
y CGROUPS MEMCG
# 1.5.0: the firewall for incoming connections (nftables, /usr/lib/rudolf/firewall) and file encryption for the data
# on RUDOLFDATA (fscrypt on ext4: /persist/vault, rudolfd unlocks it at sign-in; AES-256-XTS and AES-256-CTS)
y NETFILTER NETFILTER_ADVANCED NF_CONNTRACK NF_TABLES NF_TABLES_INET NF_TABLES_IPV4 NF_TABLES_IPV6 NFT_CT NFT_LIMIT NFT_LOG NFT_REJECT NFT_REJECT_INET
y FS_ENCRYPTION CRYPTO_AES CRYPTO_AES_NI_INTEL CRYPTO_XTS CRYPTO_CTS CRYPTO_CBC CRYPTO_ECB CRYPTO_SHA512 CRYPTO_HKDF
# 1.5.1: Bluetooth (controllers, keyboards, mice, headphones): the core built in; the USB adapters' driver as a module, loaded
# by modalias after the system is up, so the chips' firmware (rtl_bt, intel/ibt, mediatek in the modules layer) is
# there when it asks; UHID for Bluetooth LE controllers and keyboards (BlueZ's HID over GATT), AF_ALG for BlueZ's own
# crypto, hci_vhci for the tests (a virtual adapter)
y BT BT_BREDR BT_LE BT_HIDP BT_RFCOMM BT_HCIBTUSB_RTL BT_HCIBTUSB_MTK BT_HCIBTUSB_BCM UHID CRYPTO_ECDH CRYPTO_CMAC CRYPTO_USER_API_HASH CRYPTO_USER_API_SKCIPHER
m BT_HCIBTUSB BT_HCIVHCI
# 1.5.4: the digital microphones of AMD laptops, wired to the AMD audio processor (ACP) rather than the HDA codec:
# Renoir/Cezanne (ACP 3.x), Rembrandt/Mendocino (ACP 6.x: the Vivobook Go E1404FA, rev 0x6f, in acp6x-mach's list),
# Raptor Lake's ACP 6.x twin, Phoenix/Hawk Point (ACP 6.3). They need no firmware. (Intel SOF, AMD SOF and the
# speaker amplifiers need firmware: they come with it.) SND_AMD_ACP_CONFIG picks the driver for each computer.
# (ACP6x has a lower-case x: mk keeps the case, as for MT76x0U)
ACPMIC="SND_SOC SND_AMD_ACP_CONFIG SND_SOC_AMD_RENOIR SND_SOC_AMD_RENOIR_MACH SND_SOC_AMD_ACP6x SND_SOC_AMD_YC_MACH SND_SOC_AMD_RPL_ACP6x SND_SOC_AMD_ACP63_TOPLEVEL SND_SOC_AMD_PS SND_SOC_AMD_PS_MACH SND_SOC_DMIC"
mk $ACPMIC
# 1.5.4: Intel's sound processor (SOF), Tiger Lake to Panther Lake, with its firmware and topologies (firmware-sof.txt):
# laptops whose speakers or microphones go through it (DMIC, SoundWire) get SOF, the others stay on HDA
# (SND_INTEL_DSP_CONFIG chooses, as other systems do). The generic machine drivers: HDA codec + DMIC, and SoundWire.
SOFM="SND_SOC_SOF_PCI SND_SOC_SOF_TIGERLAKE SND_SOC_SOF_ELKHARTLAKE SND_SOC_SOF_ALDERLAKE SND_SOC_SOF_METEORLAKE SND_SOC_SOF_LUNARLAKE SND_SOC_SOF_PANTHERLAKE SND_SOC_SOF_INTEL_SOUNDWIRE SOUNDWIRE SOUNDWIRE_INTEL SND_SOC_INTEL_SKL_HDA_DSP_GENERIC_MACH SND_SOC_INTEL_SOUNDWIRE_SOF_MACH SND_SOC_DMIC"
SOFY="SND_SOC_SOF_TOPLEVEL SND_SOC_SOF_INTEL_TOPLEVEL SND_SOC_SOF_HDA_LINK SND_SOC_SOF_HDA_AUDIO_CODEC SND_SOC_INTEL_USER_FRIENDLY_LONG_NAMES MFD_INTEL_LPSS_PCI"
# the speaker amplifiers next to the HDA codec (without them the speakers stay silent or very quiet; headphones work):
# Cirrus CS35L41 and CS35L56 (ASUS, Lenovo, HP, Dell), TI TAS2781 (Lenovo); their tuning files are in cirrus/ and ti/
AMPS="SND_HDA_SCODEC_CS35L41_I2C SND_HDA_SCODEC_CS35L41_SPI SND_HDA_SCODEC_CS35L56_I2C SND_HDA_SCODEC_CS35L56_SPI SND_HDA_SCODEC_TAS2781_I2C"
m $SOFM $AMPS
# (SPI: the SoundWire machine driver needs it, and some Cirrus amplifiers sit on the Intel LPSS or AMD SPI controller)
SPIY="SPI SPI_MASTER SPI_MEM"
SPIM="SPI_PXA2XX SPI_AMD"
y $SPIY $SOFY
m $SPIM
# the older Intel platforms stay on HDA, as before: their SOF firmware is not shipped, and a laptop with digital
# microphones would otherwise be given to SOF and stay silent (the kernel's defaults turn them all on with SOF)
SOFOLD="SND_SOC_SOF_MERRIFIELD SND_SOC_SOF_SKYLAKE SND_SOC_SOF_KABYLAKE SND_SOC_SOF_APOLLOLAKE SND_SOC_SOF_GEMINILAKE SND_SOC_SOF_CANNONLAKE SND_SOC_SOF_COFFEELAKE SND_SOC_SOF_COMETLAKE SND_SOC_SOF_ICELAKE SND_SOC_SOF_JASPERLAKE SND_SOC_SOF_BAYTRAIL SND_SOC_SOF_BROADWELL"
n $SOFOLD
# 1.5.4: Bluetooth built into the board on a serial line (UART): cheap laptops and tablets (Realtek RTL8723BS/CS,
# Broadcom, Intel, Qualcomm). serdev attaches the chip the firmware (ACPI) describes; hci_uart drives it.
BTUART="BT_HCIUART_H4 BT_HCIUART_3WIRE BT_HCIUART_INTEL BT_HCIUART_BCM BT_HCIUART_RTL BT_HCIUART_QCA"
y SERIAL_DEV_BUS SERIAL_DEV_CTRL_TTYPORT $BTUART
m BT_HCIUART
# 1.5.4: Windows games through Steam's Proton: NT synchronization (/dev/ntsync, recent Proton), and the Steam
# Controller and Steam Deck controls (hid-steam). Controllers in Steam Input also need uinput, hidraw and xpad
# (above), all checked below. PlayStation 4 and 5 controllers (hid-playstation) need the multicolour LED class for
# their light bar: without it the driver was left out without a word, and they ran as plain HID devices.
GAMES="NTSYNC HID_STEAM LEDS_CLASS LEDS_CLASS_MULTICOLOR HID_PLAYSTATION PLAYSTATION_FF"
y $GAMES
# 1.6.4 (docs/plan-1.6.4.md Part 28, item 1b): Chromium's Gamepad API on Linux reads a controller through its joystick node
# (/dev/input/jsN, joydev; the event node only for rumble): without it Chromium mode saw no controller at all, while WebKitGTK
# (libmanette, the event node) did; pads164_engines.py measures it on GitHub's runner (joydev unloaded, then loaded). And rumble
# and the player lights the drivers offer: the Xbox-style pad's rumble and its ring light (xpad), the Switch-style pads' rumble
# (hid-nintendo; its player lights come with HID_NINTENDO), and hid-sony's (older PlayStation-style pads and their clones).
# joyperm gives jsN as it gives the event node (a controller's only, to the signed-in account's group).
PADS="INPUT_JOYDEV JOYSTICK_XPAD_FF JOYSTICK_XPAD_LEDS NINTENDO_FF SONY_FF"
y $PADS
# 1.5.4: Thunderbolt and USB4 (docks, displays and devices that use PCIe over the cable; approving them:
# /usr/lib/rudolf/thunderbolt), USB-C ports (UCSI: power roles and modes), DisplayPort and Thunderbolt over USB-C
# (with Intel's PMC mux; the USB role switch built in, or UCSI could only be a module), PCIe hot-plugging, the IOMMU
# of both makers (the kernel turns Intel's on by itself where the firmware asks for DMA protection, as Thunderbolt
# laptops do), and the Aquantia network chip of many docks
TBY="USB4 USB_ROLE_SWITCH TYPEC TYPEC_UCSI UCSI_ACPI TYPEC_DP_ALTMODE TYPEC_TBT_ALTMODE PCIEPORTBUS HOTPLUG_PCI HOTPLUG_PCI_PCIE INTEL_SCU_PCI INTEL_IOMMU AMD_IOMMU NET_VENDOR_AQUANTIA"
TBM="TYPEC_MUX_INTEL_PMC AQTION"
y $TBY
m $TBM
# 1.5.4: built-in cameras on newer Intel laptops (preview: the kernel part). Intel's camera processor IPU6 (Tiger Lake
# to Meteor Lake) and IPU7 (Lunar Lake, Panther Lake; in staging), the camera's power and light (INT3472), and the
# common sensors. Apps need libcamera on top, which comes later; devplug lists the camera until then.
CAMY="STAGING STAGING_MEDIA MEDIA_SUPPORT MEDIA_CAMERA_SUPPORT MEDIA_PCI_SUPPORT VIDEO_CAMERA_SENSOR COMMON_CLK GPIOLIB LEDS_CLASS REGULATOR INTEL_MEI"
CAMM="IPU_BRIDGE INTEL_VSC INTEL_MEI_VSC_HW INTEL_MEI_VSC VIDEO_INTEL_IPU6 VIDEO_INTEL_IPU7 INTEL_SKL_INT3472 VIDEO_OV2740 VIDEO_OV01A10 VIDEO_OV02C10 VIDEO_OV02E10 VIDEO_OV08X40 VIDEO_OV13B10 VIDEO_HI556 VIDEO_OV5675 VIDEO_HI846"
y $CAMY
m $CAMM
# 1.5.8 (plan Part 6.1): mobile data. Hotspots and phones' USB tethering (RNDIS: many hotspots and Android phones; NCM,
# MBIM and EEM: newer ones; iPhones' tethering), and cellular modules and USB sticks (QMI, and the "option" serial
# driver for their control ports). Hotspots and tethered phones hand out an address themselves; modules that must be
# told to connect wait for ModemManager (1.5.9/1.6.0).
# 1.5.9 (plan Part 1): the WWAN subsystem, for M.2 cellular modules (Qualcomm's over MHI, Intel's newer ones: IOSM),
# which ModemManager talks to through /dev/wwan*
WWANM="MHI_WWAN_CTRL MHI_WWAN_MBIM IOSM"
y WWAN MHI_BUS
m $WWANM
# 1.6.0 (plan Part 8): USB printers that are not IPP over USB (PDF or PostScript ones, /dev/usb/lpN): usblp, a module
# (/usr/lib/rudolf/usbprint unbinds it from an IPP over USB printer's interfaces, which ipp-usb needs)
m USB_PRINTER
MOBM="USB_NET_RNDIS_HOST USB_NET_CDC_NCM USB_NET_CDC_MBIM USB_NET_CDC_EEM USB_NET_HUAWEI_CDC_NCM USB_NET_QMI_WWAN USB_IPHETH USB_SERIAL USB_SERIAL_OPTION"
m $MOBM
# 1.6.0 (plan Part 3): TUN, for the CLAT on IPv6-only cellular networks (tayga, /usr/lib/rudolf/modem); veth, for the
# QEMU checks' stand-in links between network namespaces (and containers that want it)
m TUN VETH
# 1.5.8 (plan Part 7.3): Android's binder, for Android apps in a container (Waydroid, 1.5.9); built in, as Waydroid
# needs, with binderfs so each container gets its own devices
y ANDROID_BINDER_IPC ANDROID_BINDERFS
$C --set-str ANDROID_BINDER_DEVICES ""
# speed up the build
n DEBUG_INFO DEBUG_INFO_DWARF5 DEBUG_INFO_DWARF4 DEBUG_INFO_DWARF_TOOLCHAIN_DEFAULT DEBUG_INFO_BTF KALLSYMS_ALL FTRACE
$C --enable DEBUG_INFO_NONE
make olddefconfig >/dev/null
# 1.4.4: every hotkey driver is there, as a module (a dependency missing from x86_64_defconfig would drop it)
for o in $WWANM USB_PRINTER TUN VETH $ETHM; do grep -q "^CONFIG_$o=m$" .config || { echo "kconfig.sh: $o is not a module after olddefconfig"; exit 1; }; done
for o in $HOTKEYS; do grep -q "^CONFIG_$o=m$" .config || { echo "kconfig.sh: $o is not a module after olddefconfig (a dependency is missing)"; exit 1; }; done
grep -q "^CONFIG_IPV6_SIT=y\|^CONFIG_IPV6_SIT=m" .config && { echo "kconfig.sh: IPV6_SIT is still on"; exit 1; }
for o in KERNEL_ZSTD INITRAMFS_COMPRESSION_ZSTD RD_ZSTD; do grep -q "^CONFIG_$o=y$" .config || { echo "kconfig.sh: $o is not on after olddefconfig"; exit 1; }; done
# 1.4.7: the memory options are on
for o in SWAP ZSMALLOC ZRAM ZRAM_BACKEND_ZSTD ZRAM_DEF_COMP_ZSTD PSI LRU_GEN LRU_GEN_ENABLED CGROUPS MEMCG SECURITY_YAMA; do grep -q "^CONFIG_$o=y$" .config || { echo "kconfig.sh: $o is not on after olddefconfig"; exit 1; }; done
for o in $SOFM $AMPS $SPIM; do grep -q "^CONFIG_$o=m$" .config || { echo "kconfig.sh: the sound driver $o is not a module after olddefconfig"; exit 1; }; done
for o in $SOFOLD; do grep -qE "^CONFIG_$o=(y|m)$" .config && { echo "kconfig.sh: $o is on: its SOF firmware is not shipped, so it must stay on HDA"; exit 1; }; done
for o in $SOFY $SPIY; do grep -q "^CONFIG_$o=y$" .config || { echo "kconfig.sh: the sound option $o is not on after olddefconfig"; exit 1; }; done
for o in $GAMES $PADS INPUT_UINPUT HIDRAW INPUT_JOYSTICK JOYSTICK_XPAD HID_SONY HID_PLAYSTATION HID_NINTENDO; do grep -q "^CONFIG_$o=y$" .config || { echo "kconfig.sh: the games option $o is not on after olddefconfig"; exit 1; }; done
for o in $TBY; do grep -q "^CONFIG_$o=y$" .config || { echo "kconfig.sh: the Thunderbolt or USB-C option $o is not on after olddefconfig"; exit 1; }; done
for o in $TBM; do grep -q "^CONFIG_$o=m$" .config || { echo "kconfig.sh: the driver $o is not a module after olddefconfig"; exit 1; }; done
for o in $CAMM; do grep -q "^CONFIG_$o=m$" .config || { echo "kconfig.sh: the camera driver $o is not a module after olddefconfig"; exit 1; }; done
for o in $ACPMIC; do grep -q "^CONFIG_$o=m$" .config || { echo "kconfig.sh: the sound driver $o is not a module after olddefconfig"; exit 1; }; done
for o in SERIAL_DEV_BUS SERIAL_DEV_CTRL_TTYPORT $BTUART; do grep -q "^CONFIG_$o=y$" .config || { echo "kconfig.sh: the Bluetooth option $o is not on after olddefconfig"; exit 1; }; done
for o in NF_TABLES NF_TABLES_INET NFT_CT NFT_REJECT NFT_LIMIT FS_ENCRYPTION CRYPTO_XTS CRYPTO_CTS BT BT_BREDR BT_LE BT_HIDP UHID CRYPTO_ECDH CRYPTO_USER_API_HASH; do grep -q "^CONFIG_$o=y$" .config || { echo "kconfig.sh: $o is not on after olddefconfig"; exit 1; }; done
for o in BT_HCIBTUSB BT_HCIVHCI BT_RTL BT_INTEL BT_MTK BT_HCIUART BT_BCM BT_QCA; do grep -q "^CONFIG_$o=m$" .config || { echo "kconfig.sh: $o is not a module after olddefconfig"; exit 1; }; done
# 1.5.3: every Wi-Fi driver asked for is there (and the MediaTek USB ones, whose names have lower case)
for o in $WIFI; do grep -q "^CONFIG_$o=m$" .config || { echo "kconfig.sh: the Wi-Fi driver $o is not a module after olddefconfig (its menu or a dependency is off)"; exit 1; }; done
for o in MT76x0U MT76x2U; do grep -q "^CONFIG_$o=m$" .config || { echo "kconfig.sh: the Wi-Fi driver $o is not a module after olddefconfig"; exit 1; }; done
grep -q "^CONFIG_RT2X00=m$" .config || { echo "kconfig.sh: RT2X00 is not a module after olddefconfig"; exit 1; }
for o in $RT2800; do grep -q "^CONFIG_$o=y$" .config || { echo "kconfig.sh: $o is not on after olddefconfig"; exit 1; }; done
for o in $MOBM; do grep -q "^CONFIG_$o=m$" .config || { echo "kconfig.sh: the mobile data driver $o is not a module after olddefconfig"; exit 1; }; done
for o in ANDROID_BINDER_IPC ANDROID_BINDERFS; do grep -q "^CONFIG_$o=y$" .config || { echo "kconfig.sh: $o is not on after olddefconfig"; exit 1; }; done
for o in $AMDPMY; do grep -q "^CONFIG_$o=y$" .config || { echo "kconfig.sh: the sleep option $o is not on after olddefconfig (a dependency is missing)"; exit 1; }; done
for o in $AMDPMM; do grep -q "^CONFIG_$o=m$" .config || { echo "kconfig.sh: the power driver $o is not a module after olddefconfig (a dependency is missing)"; exit 1; }; done
grep -q "^CONFIG_PSI_DEFAULT_DISABLED=y" .config && { echo "kconfig.sh: PSI is off by default"; exit 1; }
# 1.6.2 (Part 35): the SMB client a module, without SMB 1 and 2.0 and without a server
for o in $SHARESM; do grep -q "^CONFIG_$o=m$" .config || { echo "kconfig.sh: the SMB client $o is not a module after olddefconfig"; exit 1; }; done
for o in $SHARESN; do grep -qE "^CONFIG_$o=(y|m)$" .config && { echo "kconfig.sh: $o is on: Rudolf OS's SMB client is SMB 2.1 and 3 only, without upcalls, and Rudolf OS serves no share"; exit 1; }; done
# 1.6.1 (plan-1.6.1.md Part 12): every kernel feature Rudolf OS's programs and security rely on, each with who needs it
# (iso/kconfig-required.txt): a tuning change that drops one stops here, by name
sh "$KDIR/systools/kreq.sh" "$KDIR/kconfig-required.txt" .config
true
