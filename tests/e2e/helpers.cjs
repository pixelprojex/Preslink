// Shared by the browser checks: a static server for site/, a browser, and a demo leaderboard.
const http = require('http');
const fs = require('fs');
const path = require('path');
const SITE = path.join(__dirname, '..', '..', 'site');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.txt': 'text/plain', '.xml': 'application/xml' };

// The headers netlify.toml gives every page ("/*"): the checks run under the same Content-Security-Policy as the site.
function siteHeaders() {
  const toml = fs.readFileSync(path.join(__dirname, '..', '..', 'netlify.toml'), 'utf8');
  const block = toml.split('[[headers]]').find((b) => /for\s*=\s*"\/\*"/.test(b)) || '';
  const out = {};
  for (const m of block.matchAll(/^\s*([A-Za-z-]+)\s*=\s*"((?:[^"\\]|\\.)*)"\s*$/gm)) if (m[1] !== 'for') out[m[1]] = m[2].replace(/\\"/g, '"');
  return out;
}

// Serves site/ as Netlify would for these checks: /admin is admin.html, a missing file is the 404 page.
function serve(port = 0) {
  const HEADERS = siteHeaders();
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/') p = '/index.html';
      if (p === '/admin') p = '/admin.html';
      if (p === '/owner') p = '/owner.html';
      const file = path.join(SITE, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
      if (!file.startsWith(SITE) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404, { ...HEADERS, 'content-type': 'text/html' }); res.end(fs.readFileSync(path.join(SITE, '404.html'))); return;
      }
      res.writeHead(200, { ...HEADERS, 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(port, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}

// Every page uses the in-browser demo backend, never the live server; the welcome animation is skipped unless asked.
async function newPage(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 390, height: 844 }, deviceScaleFactor: opts.scale || 1,
    isMobile: !!opts.mobile, hasTouch: !!opts.mobile, locale: 'en-IE', acceptDownloads: true });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) page.errors.push(m.text()); });
  // Anything the Content-Security-Policy refuses fails the check that opened the page.
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => console.error('CSP refused ' + e.violatedDirective + ' ' + e.blockedURI)));
  await page.route('**/config.js', (r) => r.fulfill({ contentType: 'application/javascript', body: 'window.PRESLINK_CONFIG={SUPABASE_URL:"",SUPABASE_KEY:""};' }));
  await page.addInitScript((splash) => {
    if (!splash) sessionStorage.setItem('preslink.nosplash', '1');
    document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '#toast{display:none!important}'; document.head.appendChild(s); });
  }, !!opts.splash);
  return page;
}

// A board of eight players and "JAK", who has played once and has nine games left, all through the demo backend.
async function seed(page, { me = true } = {}) {
  await page.evaluate(async (withMe) => {
    const m = window.PRESLINK_MOCK; m.reset(); localStorage.clear();
    for (const [k, v] of [['preslink.howSeen', true], ['preslink.practice', { errors: [6, 12, 9], n: 3 }], ['preslink.contactAsked', true], ['preslink.codeShown', true]]) localStorage.setItem(k, JSON.stringify(v));
    const perfect = (r) => { for (let t = 150; t < 2150; t++) { let x = t / 1000 + r.phase; x -= 2 * Math.floor(x / 2); const pos = x < 1 ? x : 2 - x; if (Math.abs(pos - r.target) < 1e-9) return t; } return 500; };
    const people = [['BEN', [4, 9, 14]], ['EVE', [22, 30, 41]], ['TOM', [35, 48, 60]], ['ANA', [55, 70, 90]], ['RAY', [80, 95, 120]], ['LIA', [100, 130, 140]], ['SAM', [12, 140, 20]], ['ORL', [60, 15, 30]]];
    const pay = async (id, bundle) => { const c = await m.api('checkout', { player_id: id, bundle }); await m.api('confirm', { session_id: c.session_id || new URL(c.url, location.href).searchParams.get('session_id') }); };
    for (const [ini, offs] of people) {
      const p = await m.api('register', { role: 'everyone', initials: ini });
      await pay(p.id, 'single');
      const st = await m.api('start', { player_id: p.id });
      await m.api('submit', { player_id: p.id, play_id: st.play_id, score: 0, taps: st.rounds.map((r, i) => perfect(r) + offs[i]) });
    }
    if (!withMe) return;
    const me = await m.api('register', { role: 'everyone', initials: 'JAK' });
    await pay(me.id, 'seven'); await pay(me.id, 'triple');
    const st = await m.api('start', { player_id: me.id });
    await m.api('submit', { player_id: me.id, play_id: st.play_id, score: 0, taps: st.rounds.map((r, i) => perfect(r) + [70, 60, 85][i]) });
    localStorage.setItem('preslink.player', JSON.stringify({ id: me.id, tag: me.tag, initials: me.initials, suffix: 1, display: 'JAK', role: 'everyone', claim_code: me.claim_code }));
  }, me);
  await page.reload({ waitUntil: 'networkidle' });
}

const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
module.exports = { serve, newPage, seed, noOverflow, siteHeaders, SITE };
