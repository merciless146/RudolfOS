const { chromium } = require('playwright');
(async () => { const b = await chromium.launch({ headless: false, args: ['--no-sandbox'] }); const p = await b.newPage();
  await p.goto(process.argv[2]); await p.bringToFront(); await p.waitForTimeout(+process.argv[3]); await b.close(); })();
