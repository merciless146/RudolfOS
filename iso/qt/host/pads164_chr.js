// 1.6.4 (docs/plan-1.6.4.md Part 28; track C2): the page in Playwright's Chromium, in a window on the virtual screen (not headless:
// Chromium reads game controllers only for a page that is shown and in front), for pads164_engines.py.   node pads164_chr.js URL MS
const {chromium} = require('playwright');
(async () => { const b = await chromium.launch({headless: false, args: ['--no-sandbox', '--window-size=1280,800']}); const p = await b.newPage();
  p.on('pageerror', e => console.log('pageerror ' + e.message)); await p.goto(process.argv[2]); await p.bringToFront();
  await p.waitForTimeout(+process.argv[3]); await b.close() })();
