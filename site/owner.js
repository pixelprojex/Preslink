/* PresLink Arcade: the owner's page. Connects the school's Stripe account and sets the closing date, the goal and the
   prizes, through the same API as the committee page, with the owner code as well as the committee code. Both codes
   are kept for this tab only. No framework, no build step. */
(() => {
  'use strict';
  const CONFIG = window.PRESLINK_CONFIG || {};
  const DEMO = !CONFIG.SUPABASE_URL;
  const $ = (sel) => document.querySelector(sel);
  const MESSAGES = {
    NETWORK: 'No connection. Check the internet and try again.',
    BAD_ADMIN: 'Wrong committee code.',
    LOCKED: 'Too many wrong codes. Try again in 15 minutes.',
    OWNER_ONLY: 'Wrong owner code, or OWNER_CODE is not set in Supabase yet (Edge Functions, Secrets).',
    BAD_STRIPE_KEY: 'That is not a Stripe secret key. It starts with sk_live_ or sk_test_.',
    STRIPE_KEY_REJECTED: 'Stripe did not accept that key. Copy it again from the Stripe Dashboard.',
    STRIPE_ERROR: 'Stripe had a problem. Try again in a minute.',
    BAD_DATE: 'That date is not valid.',
    BAD_GOAL: 'The goal must be a whole number of euro.',
    BAD_PRIZES: 'A prize could not be saved. Try again.',
    SERVER_ERROR: 'Something went wrong. Try again.',
  };
  const msg = (e) => MESSAGES[e && e.code] || MESSAGES.SERVER_ERROR;
  const KEY = 'preslink.ownerCodes';
  const codes = {
    get() { try { return JSON.parse(sessionStorage.getItem(KEY)) || null; } catch (_) { return null; } },
    set(v) { try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch (_) { /* this tab only */ } },
    del() { try { sessionStorage.removeItem(KEY); } catch (_) { /* nothing to clear */ } },
  };

  class ApiError extends Error { constructor(code, status) { super(code); this.code = code; this.status = status; } }
  const headers = () => {
    const h = { 'Content-Type': 'application/json', apikey: CONFIG.SUPABASE_KEY || '' };
    if ((CONFIG.SUPABASE_KEY || '').startsWith('eyJ')) h.Authorization = 'Bearer ' + CONFIG.SUPABASE_KEY;
    return h;
  };
  async function api(action, payload) {
    if (DEMO) return window.PRESLINK_MOCK.api(action, payload);
    let res;
    try { res = await fetch(CONFIG.SUPABASE_URL + '/functions/v1/api', { method: 'POST', headers: headers(), body: JSON.stringify({ action, ...payload }) }); }
    catch (_) { throw new ApiError('NETWORK', 0); }
    let data = null;
    try { data = await res.json(); } catch (_) { /* no body */ }
    if (!res.ok) throw new ApiError((data && data.error) || 'SERVER_ERROR', res.status);
    return data;
  }
  async function stats() {
    if (DEMO) return window.PRESLINK_MOCK.rpc('stats', {});
    const res = await fetch(CONFIG.SUPABASE_URL + '/rest/v1/rpc/stats', { method: 'POST', headers: headers(), body: '{}' });
    if (!res.ok) throw new ApiError('SERVER_ERROR', res.status);
    return res.json();
  }
  const call = (op, extra = {}) => { const c = codes.get() || {}; return api('admin', { code: c.code, owner_code: c.owner, op, ...extra }); };
  const show = (el, text) => { el.textContent = text || ''; el.hidden = !text; };

  // Sign in: the owner code is checked by a save that changes nothing.
  async function signIn(code, owner) {
    codes.set({ code, owner });
    await call('settings', {});
  }
  function enter() {
    $('#login').hidden = true; $('#shell').hidden = false;
    loadStripe(); loadCampaign();
  }
  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = $('#login-code').value, owner = $('#owner-code').value, btn = $('#login-submit');
    show($('#login-error'), '');
    if (!code || !owner) { show($('#login-error'), 'Type both codes.'); return; }
    btn.disabled = true;
    try { await signIn(code, owner); $('#login-code').value = ''; $('#owner-code').value = ''; enter(); }
    catch (ex) { codes.del(); show($('#login-error'), msg(ex)); }
    finally { btn.disabled = false; }
  });
  $('#signout').addEventListener('click', () => { codes.del(); location.reload(); });

  // Payments: Stripe's state, connect and disconnect.
  function paint(s) {
    const live = s && s.connected && s.mode === 'live';
    $('#pay-state').textContent = !s || !s.connected ? 'Not connected. Payments run in demo mode: games are free and nothing is charged.'
      : `Connected${s.account ? ` to ${s.account}` : ''}, ${live ? 'live: real payments.' : 'in test mode: only Stripe test cards work.'}${s.webhook ? '' : ' The webhook is missing: connect again.'}`;
    $('#pay-disconnect').hidden = !(s && s.connected);
    $('#pay-connect').textContent = s && s.connected ? 'Connect a different key' : 'Connect Stripe';
  }
  async function loadStripe() { try { paint(await call('stripe_status')); } catch (ex) { $('#pay-state').textContent = msg(ex); } }
  $('#pay-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const key = $('#stripe-key').value.trim(), btn = $('#pay-connect');
    show($('#pay-error'), ''); $('#pay-done').textContent = '';
    if (!/^sk_(live|test)_[A-Za-z0-9]{16,}$/.test(key)) { show($('#pay-error'), MESSAGES.BAD_STRIPE_KEY); return; }
    btn.disabled = true;
    try { const s = await call('stripe_connect', { secret_key: key }); $('#stripe-key').value = ''; paint(s); $('#pay-done').textContent = 'Stripe is connected.'; }
    catch (ex) { show($('#pay-error'), msg(ex)); }
    finally { btn.disabled = false; }
  });
  $('#pay-disconnect').addEventListener('click', async () => {
    if (!window.confirm('Disconnect Stripe? Payments go back to demo mode straight away: games become free.')) return;
    show($('#pay-error'), '');
    try { paint(await call('stripe_disconnect')); $('#pay-done').textContent = 'Stripe is disconnected.'; }
    catch (ex) { show($('#pay-error'), msg(ex)); }
  });

  // The campaign: closing date, goal and prizes, filled from what the site shows now.
  const PRIZES = ['everyone', 'students', 'teachers', 'first_play'];
  async function loadCampaign() {
    try {
      const s = await stats();
      $('#ends-on').value = s.ends_on || '';
      $('#goal').value = s.goal_cents ? Math.round(Number(s.goal_cents) / 100) : '';
      PRIZES.forEach((k) => { $('#prize-' + k).value = (s.prizes && s.prizes[k]) || ''; });
    } catch (_) { /* the fields stay empty; saving still works */ }
  }
  $('#camp-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    show($('#camp-error'), ''); $('#camp-done').textContent = '';
    const goal = $('#goal').value.trim();
    if (goal !== '' && !/^\d{1,7}$/.test(goal)) { show($('#camp-error'), MESSAGES.BAD_GOAL); return; }
    const prizes = {};
    PRIZES.forEach((k) => { prizes[k] = $('#prize-' + k).value.trim(); });
    const btn = $('#camp-save'); btn.disabled = true;
    try {
      await call('settings', { ends_on: $('#ends-on').value, goal_cents: goal === '' ? null : Number(goal) * 100, prizes });
      $('#camp-done').textContent = 'Saved. The site shows it at once.';
    } catch (ex) { show($('#camp-error'), msg(ex)); }
    finally { btn.disabled = false; }
  });

  // Back in the same tab: straight in.
  if (codes.get()) { call('settings', {}).then(enter).catch(() => codes.del()); }
})();
