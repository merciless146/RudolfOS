-- Rudolf OS 1.6.3.261129 (checklist V1-V3): WirePlumber's Bluetooth monitor is switched off. It asks systemd-logind
-- which session is active, Rudolf OS has no logind, and WirePlumber 0.4 then quits a moment after it starts ("failed to
-- start systemd logind monitor"), so no camera ever reached PipeWire. PulseAudio keeps Bluetooth audio, as before.
bluez_monitor.enabled = false
