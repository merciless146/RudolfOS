// 1.6.4 (the owner's ThinkPad, 2026-12-19): a throwaway home for a test's Chromium (chromehome.sh says why). A Chromium that
// installs Rudolf OS's shell from its file writes a launcher for it into its home (~/Desktop, ~/.local/share/applications,
// ~/.gnome/apps, the icons); a test's Chromium gets a home of its own under the test's folder.
//   const chromeHome = require('.../fixtures/chromehome.js'); env = Object.assign({}, process.env, chromeHome(T))
const fs = require('fs'), path = require('path');
module.exports = function chromeHome(T) {
  const h = path.join(T, 'chrome-home');
  for (const d of ['Desktop', '.local/share', '.config', '.cache']) fs.mkdirSync(path.join(h, d), {recursive: true});
  return {HOME: h, XDG_DATA_HOME: path.join(h, '.local/share'), XDG_CONFIG_HOME: path.join(h, '.config'), XDG_CACHE_HOME: path.join(h, '.cache'), XDG_DESKTOP_DIR: path.join(h, 'Desktop')};
};
