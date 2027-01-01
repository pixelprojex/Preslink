// Screenshots of every main screen at phone, iPad and desktop sizes, for looking at the design.
// Run: node e2e/shots.cjs <folder>
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { serve, newPage, seed } = require('./helpers.cjs');
const OUT = path.resolve(process.argv[2] || 'shots');
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const { server, url } = await serve();
  const browser = await chromium.launch();
  const sizes = [['ph', { width: 390, height: 844 }, true, 2], ['pad', { width: 820, height: 1180 }, true, 1], ['mac', { width: 1440, height: 900 }, false, 1]];
  for (const [tag, viewport, mobile, scale] of sizes) {
    const page = await newPage(browser, { viewport, mobile, scale });
    const shot = async (name, wait = 500, full = false) => { await page.waitForTimeout(wait); await page.screenshot({ path: path.join(OUT, `${tag}-${name}.png`), fullPage: full }); };
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(() => { window.PRESLINK_MOCK.reset(); localStorage.clear(); });
    await page.reload({ waitUntil: 'networkidle' });
    await shot('home-new', 900);
    await seed(page);
    await shot('home', 1200);
    for (const [hash, name] of [['#board', 'board'], ['#prize', 'prizes'], ['#about', 'about'], ['#you', 'you']]) {
      await page.evaluate((h) => { location.hash = h; }, hash); await shot(name, 900);
    }
    // a game: the first play sweeping, then the result
    await page.evaluate(() => { location.hash = '#home'; }); await page.waitForTimeout(400);
    await page.click('#home-play');
    await page.waitForSelector('#game.sweeping', { timeout: 8000 }); await shot('game', 700);
    for (let i = 0; i < 3; i++) {
      await page.waitForSelector('#game.sweeping', { timeout: 8000 }); await page.waitForTimeout(380 + i * 90);
      if (mobile) await page.tap('#game'); else await page.click('#game', { position: { x: 200, y: 260 } });
    }
    await page.waitForSelector('#result:not([hidden])', { timeout: 10000 }); await shot('result', 1500);
    console.log(tag, page.errors.length ? page.errors : 'no errors');
    await page.context().close();
  }
  // the committee page
  const page = await newPage(browser, { viewport: { width: 1280, height: 900 } });
  await page.goto(url, { waitUntil: 'networkidle' }); await seed(page);
  await page.goto(url + 'admin', { waitUntil: 'networkidle' });
  await page.fill('#login-code', 'PRESLINK'); await page.click('#login-submit'); await page.waitForSelector('#shell:not([hidden])');
  await page.waitForTimeout(900); await page.screenshot({ path: path.join(OUT, 'admin-overview.png'), fullPage: true });
  await page.click('#menu a[data-page="winners"]'); await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, 'admin-winners.png'), fullPage: true });
  console.log('admin', page.errors.length ? page.errors : 'no errors');
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
