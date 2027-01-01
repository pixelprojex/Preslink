// The site in a real browser (Chromium), against the in-browser demo backend: a first visit from paying to the
// result, the boards and prizes, the committee's page, and the layout at small widths.
// Run: cd tests && npm run e2e
const { chromium } = require('playwright');
const { serve, newPage, seed, noOverflow } = require('./helpers.cjs');

let failed = 0, passed = 0;
const check = (ok, what, detail = '') => { if (ok) passed++; else { failed++; console.log('FAIL ' + what + (detail ? ' | ' + detail : '')); } };
const text = (page, sel) => page.$eval(sel, (e) => e.textContent.replace(/\s+/g, ' ').trim()).catch(() => null);

const localStorage_has = (keys, k) => keys.some((x) => x.startsWith(k));
(async () => {
  const { server, url } = await serve();
  const browser = await chromium.launch();

  // 1. A first visit on a phone: the free try on Home, paying (demo), initials, a game, the result.
  {
    const page = await newPage(browser, { mobile: true });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(() => { window.PRESLINK_MOCK.reset(); localStorage.clear(); });
    await page.reload({ waitUntil: 'networkidle' });
    check(await text(page, '#home-play') === 'Play for €2', 'Home: the button says what a game costs', await text(page, '#home-play'));
    check(/Be the first/.test(await text(page, '#home-board') || ''), 'Home: an empty board invites the first score');
    // The charity first: a card at the top of Home with the money raised; the menu is in the header, the page you are on marked.
    check(/A charity game for PresLink/.test(await text(page, '.charity') || '') && /raised/.test(await text(page, '.charity-n') || ''), 'Home: the charity card leads, with the money raised', await text(page, '.charity-n'));
    check(await page.$eval('.charity', (n) => n.getBoundingClientRect().top) < await page.$eval('.hero-card', (n) => n.getBoundingClientRect().top), 'Home: the charity card comes before the game');
    check(JSON.stringify(await page.$$eval('.appbar #tabbar button', (b) => b.map((x) => x.textContent.trim()))) === JSON.stringify(['Play', 'Leaderboard', 'Charity', 'You']), 'the header menu has four plain words');
    check(await page.$eval('#tabbar [aria-current="page"]', (b) => b.dataset.tab).catch(() => null) === 'play', 'the menu marks the page you are on');
    // The free try: the bar on Home moves, a tap stops it and says what it scored, and nothing is used up or sent.
    check(/try it for free/.test(await text(page, '#try-note')), 'Home: the bar invites a free try', await text(page, '#try-note'));
    const x0 = await page.$eval('#try-marker', (m) => m.style.transform); await page.waitForTimeout(250);
    check(x0 !== await page.$eval('#try-marker', (m) => m.style.transform), 'Home: the free try light is moving');
    await page.evaluate(() => { const m = window.PRESLINK_MOCK; window.__apiCalls = []; const a = m.api; m.api = (x, p) => { window.__apiCalls.push(x); return a(x, p); }; });
    await page.tap('#try');
    const note = await text(page, '#try-note');
    check(/^That try scored \d{2,3}, (perfect|\d+ ms (late|early))\. Free tries don't count\.$/.test(note), 'Home: a try says its score and that it does not count', note);
    check(!localStorage_has(await page.evaluate(() => Object.keys(localStorage)), 'preslink.player'), 'Home: a free try makes no player');
    await page.waitForTimeout(300);
    check(!(await page.evaluate(() => window.__apiCalls)).some((x) => x === 'start' || x === 'submit' || x === 'register'), 'Home: a free try starts, sends and registers nothing', String(await page.evaluate(() => window.__apiCalls)));
    await page.tap('#try');
    check(/try it for free/.test(await text(page, '#try-note')), 'Home: a second tap starts another try');
    await page.tap('#home-play');
    await page.waitForSelector('#sheet-name:not([hidden])');
    for (const k of ['F', 'B']) await page.evaluate((x) => document.querySelector(`#sheet-name .key[data-key="${x}"]`).click(), k);
    await page.evaluate(() => document.querySelector('#name-form').requestSubmit());
    await page.waitForSelector('#cab-play:not([hidden])', { timeout: 10000 });
    check(/1 game added/.test(await text(page, '[data-screen="cabinet"]') || ''), 'after paying: one game added');
    await page.evaluate(() => document.querySelector('#cab-play').click());
    // No practice and no rules sheet in between: Start goes straight into the real game.
    await page.waitForSelector('#game.sweeping', { timeout: 8000 });
    check(await page.$$eval('.sheet:not([hidden])', (s) => s.length) === 0, 'Start opens the game itself, with nothing in front of it');
    check(await text(page, '#game-msg') === 'Play 1 of 3', 'the game says which play it is', await text(page, '#game-msg'));
    check(await page.$eval('#tabbar', (n) => !n.closest('[hidden]') && n.getBoundingClientRect().height > 0), 'the menu stays in the header during a game');
    for (let i = 0; i < 3; i++) { await page.waitForSelector('#game.sweeping', { timeout: 8000 }); await page.waitForTimeout(420 + i * 90); await page.tap('#game'); }
    await page.waitForSelector('#result:not([hidden])', { timeout: 10000 });
    await page.waitForTimeout(1200);
    const sheets = await page.$$eval('.sheet:not([hidden])', (s) => s.map((x) => x.id));
    check(sheets.includes('sheet-contact'), 'after the first game: the email sheet, in case of a win', sheets.join(','));
    await page.evaluate(() => document.querySelector('#contact-skip').click());
    const score = Number(await text(page, '#result-score'));
    check(score >= 50 && score <= 999, 'the result shows a score between 50 and 999', String(score));
    check(page.errors.length === 0, 'first visit: no errors in the page', page.errors.join(' | '));
    await page.context().close();
  }

  // 2. The boards, the prizes and the Terms.
  {
    const page = await newPage(browser, { mobile: true });
    await page.goto(url, { waitUntil: 'networkidle' });
    await seed(page);
    await page.evaluate(() => { location.hash = '#board'; }); await page.waitForTimeout(900);
    check(/You're 7th with 474/.test(await text(page, '#board-you') || ''), 'the leaderboard shows your place', await text(page, '#board-you'));
    await page.evaluate(() => { location.hash = '#prize'; }); await page.waitForTimeout(900);
    const prizes = await page.$$eval('.prize h2', (h) => h.map((x) => x.textContent.trim()));
    check(JSON.stringify(prizes) === JSON.stringify(['Top score', 'Top student', 'Top teacher', 'Best first game']), 'four prizes, no best single play', prizes.join(','));
    const terms = await page.$eval('#sheet-terms', (e) => e.textContent.replace(/\s+/g, ' '));
    check(/split by the better best play in the game, then the second, then the third/.test(terms), 'the Terms explain how equal scores are split');
    check(/play a game in front of them/.test(terms), 'the Terms say a winner may be asked to play in front of the committee');
    check(!/best single play/i.test(terms), 'the Terms no longer promise a best single play prize');
    check(page.errors.length === 0, 'boards and prizes: no errors', page.errors.join(' | '));
    await page.context().close();
  }

  // 3. The committee page: winners with their marks, the leaders, pausing payments.
  {
    const page = await newPage(browser, { viewport: { width: 1280, height: 900 } });
    await page.goto(url, { waitUntil: 'networkidle' });
    await seed(page, { me: false });
    // Two identical games at the top, each within 2 ms on every play: level, and to be checked.
    await page.evaluate(async () => {
      const m = window.PRESLINK_MOCK;
      const perfect = (r) => { for (let t = 150; t < 2150; t++) { let x = t / 1000 + r.phase; x -= 2 * Math.floor(x / 2); const pos = x < 1 ? x : 2 - x; if (Math.abs(pos - r.target) < 1e-9) return t; } return 500; };
      for (const ini of ['ZOE', 'ZAC']) {
        const p = await m.api('register', { role: 'everyone', initials: ini });
        const c = await m.api('checkout', { player_id: p.id, bundle: 'single' }); await m.api('confirm', { session_id: c.session_id || new URL(c.url, location.href).searchParams.get('session_id') });
        const st = await m.api('start', { player_id: p.id });
        await m.api('submit', { player_id: p.id, play_id: st.play_id, score: 0, taps: st.rounds.map((r, i) => perfect(r) + [0, 1, 2][i]) });
        await new Promise((r) => setTimeout(r, 20));
      }
    });
    await page.goto(url + 'admin', { waitUntil: 'networkidle' });
    await page.fill('#login-code', 'PRESLINK'); await page.click('#login-submit');
    await page.waitForSelector('#shell:not([hidden])'); await page.waitForTimeout(900);
    const leaders = await page.$$eval('#ov-leaders tbody tr', (r) => r.map((x) => x.children[0].textContent.trim() + ':' + x.children[1].textContent.trim()));
    check(JSON.stringify(leaders) === JSON.stringify(['Everyone board:ZOE', 'Students board:Nobody yet', 'Teachers board:Nobody yet', 'First game:ZOE']), 'Overview: four leaders, the earlier of two identical games first', leaders.join(' / '));
    await page.click('#menu a[data-page="winners"]'); await page.waitForTimeout(900);
    const slots = await page.$$eval('#win-slots table', (t) => t.map((x) => x.dataset.slot));
    check(JSON.stringify(slots) === JSON.stringify(['everyone', 'students', 'teachers', 'first_play']), 'Winners: four prizes', slots.join(','));
    const top = await page.$$eval('#win-slots table[data-slot="everyone"] tbody tr', (r) => r.map((x) => x.textContent.replace(/\s+/g, ' ')));
    check(/ZOE/.test(top[0]) && /Level: play-off/.test(top[0]) && /Check in person/.test(top[0]), 'Winners: first place marked level and to check', top[0]);
    check(/ZAC/.test(top[1]) && /Level: play-off/.test(top[1]), 'Winners: second place marked level too', top[1]);
    check(!/Level/.test(top[2] || ''), 'Winners: third place is not level', top[2]);
    // Pausing payments stops a checkout; resuming lets it through.
    await page.click('#menu a[data-page="overview"]'); await page.waitForTimeout(500);
    await page.click('#pause-btn'); await page.click('.confirm [data-cf="ok"]');
    await page.waitForFunction(() => /Paused by the committee/.test(document.querySelector('#cp-pay').textContent));
    const paused = await page.evaluate(async () => { const m = window.PRESLINK_MOCK; const p = await m.api('register', { role: 'everyone', initials: 'PZZ' }); try { await m.api('checkout', { player_id: p.id, bundle: 'single' }); return 'ALLOWED'; } catch (e) { return e.code; } });
    check(paused === 'PAUSED', 'while paused a payment is refused', paused);
    await page.click('#pause-btn'); await page.click('.confirm [data-cf="ok"]');
    await page.waitForFunction(() => !/Paused/.test(document.querySelector('#cp-pay').textContent));
    check(page.errors.length === 0, 'committee page: no errors', page.errors.join(' | '));
    await page.context().close();
  }

  // 4. Nothing runs off the side of a small phone.
  for (const width of [320, 390]) {
    const page = await newPage(browser, { viewport: { width, height: 700 }, mobile: true });
    await page.goto(url, { waitUntil: 'networkidle' });
    await seed(page);
    const bad = [];
    for (const h of ['#home', '#board', '#prize', '#about', '#you']) {
      await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(500);
      if (!(await noOverflow(page))) bad.push(h);
    }
    check(!bad.length, `${width}px: no sideways scroll`, bad.join(','));
    await page.context().close();
  }

  // 5. The owner's page: both codes, Stripe connected, the campaign saved and shown on the site.
  {
    const page = await newPage(browser, { viewport: { width: 1024, height: 900 } });
    await page.goto(url, { waitUntil: 'networkidle' });
    await seed(page, { me: false });
    await page.goto(url + 'owner', { waitUntil: 'networkidle' });
    await page.fill('#login-code', 'PRESLINK'); await page.fill('#owner-code', 'WRONG'); await page.click('#login-submit');
    await page.waitForSelector('#login-error:not([hidden])');
    check(/Wrong owner code/.test(await text(page, '#login-error')), 'owner page: a wrong owner code is refused', await text(page, '#login-error'));
    await page.fill('#login-code', 'PRESLINK'); await page.fill('#owner-code', 'OWNER'); await page.click('#login-submit');
    await page.waitForSelector('#shell:not([hidden])');
    await page.waitForFunction(() => /Not connected/.test(document.querySelector('#pay-state').textContent));
    await page.fill('#stripe-key', 'sk_test_' + 'a'.repeat(24)); await page.click('#pay-connect');
    await page.waitForFunction(() => /Connected to Demo account, in test mode/.test(document.querySelector('#pay-state').textContent));
    check(await page.$eval('#stripe-key', (e) => e.value) === '', 'owner page: Stripe connects and the key field is cleared');
    await page.fill('#ends-on', '2027-03-20'); await page.fill('#goal', '2500'); await page.fill('#prize-everyone', 'A €50 One4All voucher');
    await page.click('#camp-save'); await page.waitForFunction(() => /Saved/.test(document.querySelector('#camp-done').textContent));
    const st = await page.evaluate(() => window.PRESLINK_MOCK.rpc('stats', {}));
    check(st.ends_on === '2027-03-20' && st.goal_cents === 250000 && st.prizes.everyone === 'A €50 One4All voucher', 'owner page: the date, goal and prize are saved', JSON.stringify([st.ends_on, st.goal_cents, st.prizes.everyone]));
    check(page.errors.length === 0, 'owner page: no errors', page.errors.join(' | '));
    await page.context().close();
  }

  // 6. The other pages, under the same policy: the poster draws its QR code, the old QR address moves on, the 404.
  {
    const page = await newPage(browser, { viewport: { width: 900, height: 1200 } });
    await page.goto(url + 'poster.html?f=a4', { waitUntil: 'networkidle' });
    check(await page.$('#qr svg') !== null, 'the poster draws its QR code');
    await page.goto(url + 'qr.html?f=a3', { waitUntil: 'networkidle' });
    check(/poster\.html\?f=a3$/.test(page.url()), 'the old QR address moves on to the poster', page.url());
    await page.goto(url + 'no-such-page', { waitUntil: 'networkidle' });
    check(/PresLink/.test(await page.title()), 'a missing page shows the 404 page', await page.title());
    check(page.errors.length === 0, 'poster, QR and 404 pages: no errors and nothing refused', page.errors.join(' | '));
    await page.context().close();
  }

  await browser.close(); server.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('ERROR', e); process.exit(1); });
