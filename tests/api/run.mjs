// The API (supabase/functions/api/index.ts), run in Node with a fake database and a fake Stripe: the security fixes of
// 1 January 2027. Run: cd tests && node --experimental-strip-types api/run.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = pathToFileURL(path.join(here, '..', '..', 'supabase', 'functions', 'api', 'index.ts')).href;
let failed = 0, passed = 0;
const check = (ok, what, detail = '') => { if (ok) passed++; else { failed++; console.log('FAIL ' + what + (detail ? ' | ' + detail : '')); } };

const PLAYER = '11111111-2222-4333-8444-555555555555';
let calls = [];
let rpcs = {};
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  const body = init.body ? (typeof init.body === 'string' && init.body.startsWith('{') ? JSON.parse(init.body) : String(init.body)) : null;
  calls.push({ url: u, body });
  if (u.includes('/rest/v1/rpc/')) {
    const name = u.split('/rpc/')[1];
    const r = rpcs[name];
    if (typeof r === 'function') return r(body);
    if (r !== undefined) return json(r);
    return json({ message: 'unexpected rpc ' + name }, 404);
  }
  if (u.includes('/v1/checkout/sessions')) {
    if ((init.method || 'GET') === 'POST') return json({ id: 'cs_test_abc', url: 'https://checkout.stripe.com/c/pay/cs_test_abc' });
    return json(stripeSession);
  }
  return json({ error: 'unexpected ' + u }, 500);
};
let stripeSession = {};
const ENV = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service', OWNER_CODE: 'owner-code-123' };
globalThis.Deno = { env: { get: (k) => ENV[k] }, serve: () => {} };

const load = async (tag, extraEnv) => { Object.assign(ENV, extraEnv); const m = await import(SRC + '?' + tag); for (const k of Object.keys(extraEnv)) delete ENV[k]; return m; };
const live = await load('live', { STRIPE_SECRET_KEY: 'sk_test_' + 'x'.repeat(24) });
const demo = await load('demo', {});
const post = (api, body, headers = {}) => api.handler(new Request('https://proj.supabase.co/functions/v1/api', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }));
const base = () => ({
  me_player: { id: PLAYER, initials: 'ABC', banned: false, claim_code: '1234' },
  spend_check: { spent_cents: 0 },
  payments_paused: false,
  note_checkout: null,
  check_locked: null,
  note_attempt: null,
  app_secret_get: '',
});

// N16: a live checkout returns the payer to the real site, whatever Origin the request claims.
calls = []; rpcs = base();
let r = await post(live, { action: 'checkout', player_id: PLAYER, bundle: 'single' }, { origin: 'https://evil.example' });
check(r.status === 200, 'live checkout opens', String(r.status));
const sent = calls.find((c) => c.url.endsWith('/v1/checkout/sessions'));
const params = new URLSearchParams(sent ? sent.body : '');
check(params.get('success_url') === 'https://preslink.netlify.app/?session_id={CHECKOUT_SESSION_ID}', 'N16: the return address is the real site, not the Origin header', params.get('success_url'));
check(!/evil/.test(sent ? sent.body : ''), 'N16: nothing of the made-up Origin reaches Stripe');
// S6: the checkout expires after just over 30 minutes and is noted for the limits.
const exp = Number(params.get('expires_at')) - Date.now() / 1000;
check(exp > 1800 && exp < 1900, 'S6: a checkout expires after just over 30 minutes', String(exp));
const noted = calls.find((c) => c.url.endsWith('/rpc/note_checkout'));
check(noted && noted.body.p_session_id === 'cs_test_abc' && noted.body.p_amount_cents === 200 && noted.body.p_player_id === PLAYER, 'S6: the open checkout is noted with its amount', JSON.stringify(noted && noted.body));

// Demo mode still works from a local copy of the site.
calls = []; rpcs = base();
r = await post(demo, { action: 'checkout', player_id: PLAYER, bundle: 'single' }, { origin: 'http://localhost:8787' });
const d = await r.json();
check(r.status === 200 && d.demo && d.url.startsWith('http://localhost:8787/?session_id=cs_demo_single_'), 'demo checkout returns to the local page', JSON.stringify(d).slice(0, 100));

// A9a, second key: wrong sign-in codes are counted per connection, and a locked connection is refused.
calls = []; rpcs = { ...base(), signin_player: { error: 'BAD_SIGNIN' } };
r = await post(live, { action: 'signin', initials: 'ABC', code: '0000' }, { 'cf-connecting-ip': '203.0.113.9' });
check(r.status === 400 && (await r.json()).error === 'BAD_SIGNIN', 'a wrong code is refused');
const noteS = calls.find((c) => c.url.endsWith('/rpc/note_attempt'));
check(noteS && /^signin-conn:[0-9a-f]{16}$/.test(noteS.body.p_scope) && noteS.body.p_max === 50, 'A9a: the wrong code is counted for that connection', JSON.stringify(noteS && noteS.body));
check(!calls.some((c) => JSON.stringify(c.body || '').includes('203.0.113.9')), 'the connection is kept only as a scrambled key, never the address');
rpcs = { ...base(), check_locked: (b) => (b.p_scope.startsWith('signin-conn:') ? json({ message: 'LOCKED' }, 400) : json(null)), signin_player: { id: PLAYER } };
r = await post(live, { action: 'signin', initials: 'ABC', code: '1234' }, { 'cf-connecting-ip': '203.0.113.9' });
check(r.status === 400 && (await r.json()).error === 'LOCKED', 'A9a: a connection locked for guessing is refused, even with a right code');
calls = []; rpcs = { ...base(), signin_player: { error: 'BAD_SIGNIN' } };
r = await post(live, { action: 'signin', initials: 'ABC', code: '0000' }, { 'x-forwarded-for': '203.0.113.50' });
check(!calls.some((c) => c.url.endsWith('/rpc/note_attempt')), 'an x-forwarded-for header, which the caller can write, is not used as the connection');
calls = []; rpcs = { ...base(), signin_player: { id: PLAYER } };
r = await post(live, { action: 'signin', initials: 'ABC', code: '1234' });
check(r.status === 200 && !calls.some((c) => c.url.endsWith('/rpc/note_attempt')), 'a right code with no connection key signs in and counts nothing');

// A9b: wrong committee codes stop that connection after eight, not the whole committee.
calls = []; rpcs = { ...base(), admin_verify: 'BAD_ADMIN', admin_campaign: { error: 'BAD_ADMIN' } };
r = await post(live, { action: 'admin', code: 'wrong', op: 'campaign' }, { 'cf-connecting-ip': '198.51.100.4' });
const noteA = calls.find((c) => c.url.endsWith('/rpc/note_attempt'));
check(r.status === 400 && noteA && /^admin-conn:/.test(noteA.body.p_scope) && noteA.body.p_max === 8, 'A9b: a wrong committee code is counted for that connection', JSON.stringify(noteA && noteA.body));
calls = []; rpcs = { ...base(), admin_verify: null, admin_campaign: { ends_on: '' } };
r = await post(live, { action: 'admin', code: 'right', op: 'campaign' }, { 'cf-connecting-ip': '198.51.100.4' });
check(r.status === 200 && !calls.some((c) => c.url.endsWith('/rpc/note_attempt')), 'the right committee code counts nothing against the connection');

// A5: a school email has a length limit before the database is asked.
calls = []; rpcs = base();
r = await post(live, { action: 'contact', player_id: PLAYER, email: 'a@example.com', school_email: 'x'.repeat(130) + '@pbccork.ie' });
check(r.status === 400 && (await r.json()).error === 'BAD_SCHOOL_EMAIL' && !calls.some((c) => c.url.endsWith('/rpc/set_contact')), 'A5: a school email over 120 characters is refused');

// S7: a paid session id gives back the player only in the hour after the checkout opened.
const paidSession = (ageS) => ({ id: 'cs_test_abc', created: Math.floor(Date.now() / 1000) - ageS, payment_status: 'paid', amount_total: 200, currency: 'eur', metadata: { player_id: PLAYER, bundle: 'single' } });
rpcs = { ...base(), grant_credits: { granted: false, credits: 1 } };
stripeSession = paidSession(60);
r = await post(live, { action: 'confirm', session_id: 'cs_test_abc' });
check((await r.json()).player?.id === PLAYER, 'a fresh payment link brings the player back');
stripeSession = paidSession(7200);
r = await post(live, { action: 'confirm', session_id: 'cs_test_abc' });
const old = await r.json();
check(old.paid === true && old.player === undefined, 'S7: a two-hour-old payment link no longer hands out the player', JSON.stringify(old));

// S2: new players are counted per connection, with a ceiling a whole school can't reach.
calls = []; rpcs = { ...base(), register_player: { id: PLAYER } };
r = await post(live, { action: 'register' }, { 'cf-connecting-ip': '192.0.2.1' });
const noteR = calls.find((c) => c.url.endsWith('/rpc/note_attempt'));
check(r.status === 200 && noteR && /^register-conn:/.test(noteR.body.p_scope) && noteR.body.p_max === 2000, 'S2: a new player is counted for that connection', JSON.stringify(noteR && noteR.body));

// The best single play is no longer a prize the owner can set.
rpcs = { ...base(), admin_verify: null, check_locked: null, note_attempt: null, admin_set_settings: { ok: true } };
r = await post(live, { action: 'admin', code: 'right', owner_code: 'owner-code-123', op: 'settings', prizes: { best_light: 'A medal' } });
check(r.status === 400 && (await r.json()).error === 'BAD_PRIZES', 'the best single play prize can no longer be set');
r = await post(live, { action: 'admin', code: 'right', owner_code: 'owner-code-123', op: 'settings', prizes: { first_play: 'A medal' } });
check(r.status === 200, 'the first game prize can be set by the owner');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
