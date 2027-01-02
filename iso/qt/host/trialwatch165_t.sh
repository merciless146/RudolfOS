#!/bin/sh
# 1.6.5: the start that tries an extension (trialwatch): its log is on the disk while it goes on, the desktop's answer ends it, and only with NVIDIA's driver chosen does a start without a desktop restart by itself.
H=$(cd "$(dirname "$0")/../.." && pwd); S=$H/sys/root/usr/lib/rudolf/trialwatch; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; N=0; F=0
ok() { N=$((N + 1)); if [ "$2" = 1 ]; then echo "PASS $1"; else F=$((F + 1)); echo "FAIL $1"; fi; }
mkdir -p "$T/bin"; printf '#!/bin/sh\ncat "$DMF"\n' > "$T/bin/dmesg"; chmod +x "$T/bin/dmesg"
new() { rm -rf "$T/p" "$T/r"; mkdir -p "$T/p/pkg/sysext" "$T/p/etc" "$T/p/var/log" "$T/r"; echo "1 system extensions" > "$T/r/startup-times"; echo "[ 1.0] first" > "$T/dmesg"; }
run() { DMF=$T/dmesg PATH=$T/bin:$PATH TW_P=$T/p TW_RUN=$T/r TW_STEP=0.05 TW_WAIT=$1 TW_REBOOT="echo yes > $T/p/rebooted" timeout 20 sh "$S"; }
D=$T/p/var/log/trial
new; run 5; ok "1. nothing on trial: nothing done" "$([ ! -e "$D" ] && echo 1)"
new; echo "nvidia-driver 595" > "$T/p/pkg/sysext/trying"; echo nvidia > "$T/p/etc/gpu-driver"; run 400 & sleep 0.4; echo "[ 2.0] NVRM: loading" >> "$T/dmesg"
# (waited for, not a fixed 0.4 s: it puts each step on the disk (sync), which takes a second on a busy machine; the trial is still on all the while)
i=0; while [ $i -lt 100 ] && ! grep -q NVRM "$D/kernel.log" 2>/dev/null; do sleep 0.1; i=$((i + 1)); done
ok "2. the kernel's words are on the disk while the start goes on" "$(grep -q NVRM "$D/kernel.log" && grep -q "system extensions" "$D/startup-times" && grep -q nvidia "$D/on-trial" && echo 1)"
rm "$T/p/pkg/sysext/trying"; wait; ok "3. the desktop answered: it ends, no restart" "$(grep -q answered "$D/end" && [ ! -e "$T/p/rebooted" ] && echo 1)"
echo "nvidia-driver 595" > "$T/p/pkg/sysext/trying"; run 4; ok "4. NVIDIA's driver and no desktop: restarted by itself, and the trial is still known to the next start" "$([ -e "$T/p/rebooted" ] && grep -q "restarted by itself" "$D/end" && [ -s "$T/p/pkg/sysext/trying" ] && echo 1)"
ok "5. the start before is kept beside it" "$(grep -q answered "$D.1/end" && echo 1)"
rm -f "$T/p/rebooted"; echo open > "$T/p/etc/gpu-driver"; run 4; ok "6. another extension: written down, never restarted" "$([ ! -e "$T/p/rebooted" ] && grep -q "no answer" "$D/end" && echo 1)"
ok "7. only root can read it" "$([ "$(stat -c %a "$D")" = 700 ] && echo 1)"
I=$H/sys/root/sbin/rudolf-init; ok "8. started right after the extensions are put in place, before the devices" "$(awk '/^\[ -x \/usr\/lib\/rudolf\/sysext \]/{a=NR} /trialwatch >/{b=NR} /udevadm trigger --type=subsystems/{c=NR} END{print (a&&a<b&&b<c)?1:0}' "$I")"
echo "$((N - F))/$N passed"; [ $F = 0 ]
