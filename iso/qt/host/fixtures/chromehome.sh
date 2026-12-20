# 1.6.4 (the owner's ThinkPad, 2026-12-19): a throwaway home for a test's Chromium. A Chromium that installs Rudolf OS's shell
# from its file (--install-isolated-web-app-from-file) writes a launcher for it into its home: ~/Desktop (when it is there),
# ~/.local/share/applications, ~/.gnome/apps and the icons. Run on the owner's laptop, six tests' "Rudolf OS" launchers were
# left on the account's Desktop, starting a Chromium and a profile that were long gone. A test's Chromium is given a home of
# its own under the test's folder, so nothing of it reaches the real one.
#   . chromehome.sh; chrome_home DIR      sets CHOME (DIR/chrome-home) and CHENV (the variables, for "env $CHENV ...")
chrome_home() {
	CHOME=$1/chrome-home; mkdir -p "$CHOME/Desktop" "$CHOME/.local/share" "$CHOME/.config" "$CHOME/.cache"
	CHENV="HOME=$CHOME XDG_DATA_HOME=$CHOME/.local/share XDG_CONFIG_HOME=$CHOME/.config XDG_CACHE_HOME=$CHOME/.cache XDG_DESKTOP_DIR=$CHOME/Desktop"
}
