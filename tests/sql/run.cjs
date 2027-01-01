// The database, checked in a throwaway Postgres (PGlite): every migration in order, then what matters for a fair
// campaign. Run: cd tests && npm install && npm run sql
const { PGlite } = require('@electric-sql/pglite');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const MIG = path.join(__dirname, '..', '..', 'supabase', 'migrations');

let failed = 0, passed = 0;
const check = (ok, what, detail = '') => { if (ok) passed++; else { failed++; console.log('FAIL ' + what + (detail ? ' | ' + detail : '')); } };

// The light's position and a play's distance from the line, as the app and round_score() work them out.
const posAt = (ms, phase, speed) => { let x = ms / speed + phase; x -= 2 * Math.floor(x / 2); return x < 1 ? x : 2 - x; };
// A tap, in ms after the light set off, that lands exactly `err` ms from the line (late).
const tapFor = (round, err, speed = 1000) => {
  for (let t = 60; t < 4000; t++) if (Math.round(Math.abs(posAt(t, round.phase, speed) - round.target) * speed) === err) {
    if (posAt(t + 1, round.phase, speed) !== posAt(t, round.phase, speed)) return t;
  }
  throw new Error('no tap for ' + err);
};

(async () => {
  const db = new PGlite();
  await db.exec('create role anon; create role authenticated; create role service_role;');
  const files = fs.readdirSync(MIG).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort();
  for (const f of files) {
    const sql = fs.readFileSync(path.join(MIG, f), 'utf8');
    if (f.startsWith('0007_')) {
      // A new enum value has to be committed before it is used.
      const marker = "add value if not exists 'everyone';";
      const cut = sql.indexOf(marker) + marker.length;
      await db.exec(sql.slice(0, cut)); await db.exec(sql.slice(cut));
    } else await db.exec(sql);
  }
  check(true, `${files.length} migrations applied`);
  const q = async (s, p) => (await db.query(s, p)).rows;
  const one = async (s, p) => (await q(s, p))[0];

  // 0. The new file stays within what the owner's SQL tool runs without a prompt.
  const newest = files.filter((f) => f >= '0032');
  for (const f of newest) check(!/\bdrop\b|\bdelete\b/i.test(fs.readFileSync(path.join(MIG, f), 'utf8')), `${f}: no drop or delete`);

  // 1. Only three functions answer the public key; every table is closed to it.
  const open = (await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                          where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute') order by 1`)).map((r) => r.proname);
  check(JSON.stringify(open) === JSON.stringify(['board', 'spot_prizes', 'stats']), 'the public key runs only board, spot_prizes and stats', open.join(','));
  const tables = await q(`select c.relname, c.relrowsecurity as rls, has_table_privilege('anon', c.oid, 'select') as sel,
                                 has_table_privilege('anon', c.oid, 'insert') as ins, has_table_privilege('anon', c.oid, 'update') as upd
                            from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'`);
  check(tables.every((t) => t.rls && !t.sel && !t.ins && !t.upd), 'every table: row security on, nothing granted to the public key',
    tables.filter((t) => !t.rls || t.sel || t.ins || t.upd).map((t) => t.relname).join(','));

  // 2. Games with exact errors, as the server scores them.
  const CODE = 'K7M2P9QX';
  await q('select public.admin_set_code(null, $1)', [CODE]);
  const rounds = (await one("select public.day_rounds((now() at time zone 'Europe/Dublin')::date) as r")).r;
  let n = 0;
  const player = async (ini) => {
    const p = (await one('select public.register_player($1, $2) as r', ['everyone', ini])).r;
    await q('select public.grant_demo_credits($1, 7, $2)', [p.id, 'cs_demo_t_' + (++n)]);
    return p.id;
  };
  const game = async (pid, errs, ago = 0) => {
    const s = (await one('select public.start_play($1) as r', [pid])).r;
    await q("update public.plays set started_at = now() - interval '10 minutes' where id = $1", [s.play_id]);
    const taps = errs.map((e, i) => tapFor(s.rounds[i], e));
    const r = (await one('select public.submit_play($1, $2, 0, $3::jsonb, null) as r', [pid, s.play_id, JSON.stringify(taps)])).r;
    if (ago) await q("update public.plays set finished_at = finished_at - ($2 || ' minutes')::interval where id = $1", [s.play_id, String(ago)]);
    return { ...r, play_id: s.play_id };
  };
  const light = async (e) => (await one('select public.round_score($1, $2, $3, 1000) as s', [tapFor(rounds[0], e), rounds[0].phase, rounds[0].target])).s;
  const L = {}; for (const e of [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 20]) L[e] = await light(e);
  check(L[0] === 999 && L[1] === 979 && L[2] === 963 && L[3] === 948, 'the points for 0, 1, 2 and 3 ms off', JSON.stringify(L));

  // Two games with the same score but different plays: the better best play ranks higher, whoever was first.
  // Find two sets of errors with the same rounded average and a different best play.
  let pairA = null, pairB = null;
  const sets = [];
  for (let a = 0; a <= 12; a++) for (let b = a; b <= 12; b++) for (let c = b; c <= 12; c++) sets.push([a, b, c]);
  const avg = (s) => Math.round((L2(s[0]) + L2(s[1]) + L2(s[2])) / 3);
  const cache = {};
  async function fill() { for (let e = 0; e <= 12; e++) cache[e] = await light(e); }
  await fill();
  function L2(e) { return cache[e]; }
  outer: for (const s of sets) for (const t of sets) {
    if (avg(s) === avg(t) && L2(s[0]) > L2(t[0])) { pairA = s; pairB = t; break outer; }
  }
  check(pairA && pairB, 'two different games with the same score exist', JSON.stringify([pairA, pairB]));

  const earlyWorse = await player('BCD');  // the same score first, with the weaker best play
  const lateBetter = await player('CDF');
  await game(earlyWorse, pairB, 30);
  await game(lateBetter, pairA, 5);
  let board = await q("select * from public.board_detail('everyone')");
  const rankOf = (pid, rows) => (rows.find((r) => r.player_id === pid) || {}).rank;
  check(board[0].score === board[1].score, 'the two games have the same score', `${board[0].score} ${board[1].score}`);
  check(rankOf(lateBetter, board) === 1 && rankOf(earlyWorse, board) === 2, 'equal scores: the better best play ranks higher, even though it came later');

  // Identical to the millisecond: the earlier one ranks higher, and the committee sees both as level.
  const twinLate = await player('DFG');
  const twinEarly = await player('FGH');
  await game(twinLate, [4, 5, 6], 2);
  await game(twinEarly, [4, 5, 6], 20);
  board = await q("select * from public.board_detail('everyone')");
  const rl = rankOf(twinLate, board), re = rankOf(twinEarly, board);
  check(re === rl - 1, 'identical games: the earlier one ranks just above', `${re} ${rl}`);

  // A player's best game: of their two games with the same score, the one with the better best play counts.
  const two = await player('GHJ');
  await game(two, pairB, 50);
  const g2 = await game(two, pairA, 1);
  const mine = (await q("select * from public.board_detail('everyone')")).find((r) => r.player_id === two);
  check(mine.play_id === g2.play_id, "a player's best game is chosen by score, then plays");

  // The public board and campaign_board agree with board_detail.
  const pub = (await one("select public.board('everyone') as b")).b;
  const cb = await q("select * from public.campaign_board('everyone')");
  const bd = await q("select d.rank, d.score, public.player_tag(d.player_id) as tag from public.board_detail('everyone') d order by d.rank");
  check(JSON.stringify(pub.map((r) => [r.rank, r.tag, r.score])) === JSON.stringify(bd.map((r) => [r.rank, r.tag, r.score])), 'the public board is board_detail, in the same order');
  check(JSON.stringify(cb.map((r) => r.rank)) === JSON.stringify(cb.map((_, i) => i + 1)), 'ranks run 1, 2, 3 with no repeats');

  // 3. Games a person rarely plays and a script easily does are marked for a check: every play within 2 ms, or a game
  // of 940 or more (a script adding small random errors). A fine human game is not.
  const sharp = await player('HJK');
  const gs = await game(sharp, [0, 1, 2]);
  const bot = await player('JKM');
  const gb = await game(bot, [2, 3, 4]);
  const human = await player('KMN');
  const gh = await game(human, [4, 8, 12]);
  const ck = async (id) => (await one('select check_reason, lights, score from public.plays where id = $1', [id]));
  const cs = await ck(gs.play_id), cb2 = await ck(gb.play_id), ch = await ck(gh.play_id);
  check(cs.check_reason === 'precise' && JSON.stringify(cs.lights) === JSON.stringify([999, 979, 963]), 'all three within 2 ms: marked, plays kept best first', JSON.stringify(cs));
  check(cb2.check_reason === 'precise' && cb2.score >= 940, 'a game of 940 or more with small errors: marked', JSON.stringify(cb2));
  check(ch.check_reason === null && ch.score < 940, 'a fine human game: not marked', JSON.stringify(ch));

  // 4. The committee's winners: the top three of each prize, level pairs and checks, and no best-single-play prize.
  const w = (await one('select public.admin_winners($1) as w', [CODE])).w;
  check(!('best_light' in w), 'no best single play prize for the committee');
  check(['everyone', 'students', 'teachers', 'first_play'].every((k) => Array.isArray(w[k])), 'the four prizes are listed');
  const top = w.everyone;
  check(top.length === 3 && top[0].initials === 'HJK' && top[0].check === 'precise', 'the top of the board, with its check', JSON.stringify(top.map((r) => [r.initials, r.score, r.check])));
  check((await one('select public.admin_winners($1) as w', ['WRONG-CODE'])).w.error === 'BAD_ADMIN', 'winners need the committee code');
  // Make the top two identical and see them marked level.
  const twin2 = await player('KMN');
  await game(twin2, [0, 1, 2], 1);
  const w2 = (await one('select public.admin_winners($1) as w', [CODE])).w.everyone;
  check(w2[0].level === true && w2[1].level === true && w2[0].score === w2[1].score && w2[2].score < w2[1].score, 'identical games at the top are marked level', JSON.stringify(w2.map((r) => [r.initials, r.score, r.level])));

  // 5. The first-game prize: first games only, split by their plays.
  const sp = (await one('select public.spot_prizes() as s')).s;
  check(sp.best_light === null, 'the public spot prizes no longer name a best single play');
  const fg = await q('select * from public.first_games()');
  check(sp.first_play && sp.first_play.initials === (await one('select public.display_name(initials, suffix) as d from public.players where id = $1', [fg[0].player_id])).d, 'the first-game prize is the top of first_games()');
  check(fg.every((r) => r.play_id !== g2.play_id), "a player's later game never counts as their first");

  // 6. A score arrives only from its taps: what the browser claims is ignored, and impossible taps are refused.
  const cheat = await player('MNP');
  const s = (await one('select public.start_play($1) as r', [cheat])).r;
  let err = null;
  try { await q('select public.submit_play($1, $2, 999, $3::jsonb, null)', [cheat, s.play_id, JSON.stringify([5000, 5000, 5000])]); } catch (e) { err = e.message; }
  check(err === 'BAD_TAP', 'taps adding up to more time than has passed are refused', err);
  try { err = null; await q('select public.submit_play($1, $2, 1000, $3::jsonb, null)', [cheat, s.play_id, JSON.stringify([10, 10, 10])]); } catch (e) { err = e.message; }
  check(err === 'BAD_TAP', 'taps faster than a person are refused', err);
  const maxScore = (await one('select max(score) as m from public.plays')).m;
  check(maxScore <= 999, 'no game scores 1000', String(maxScore));

  // 7. Security fixes (0034).
  // A9a: the attacker gives their own player the victim's initials; their own right code no longer clears the count.
  const victim = (await one('select public.register_player($1, $2) as r', ['everyone', 'PQR'])).r;
  const attacker = (await one('select public.register_player($1, $2) as r', ['everyone', 'PQR'])).r;
  const wrong = (c) => String((Number(c) + 1) % 10000).padStart(4, '0');
  const signin = async (ini, code) => { try { return (await one('select public.signin_player($1, $2) as r', [ini, code])).r; } catch (e) { return { error: e.message }; } };
  for (let i = 0; i < 9; i++) await signin('PQR', wrong(victim.claim_code) === attacker.claim_code ? wrong(wrong(victim.claim_code)) : wrong(victim.claim_code));
  const own = await signin('PQR#2', attacker.claim_code);
  check(own && own.id === attacker.id, "the attacker's own right code still signs them in", JSON.stringify(own).slice(0, 80));
  const tenth = await signin('PQR', '0000' === victim.claim_code || '0000' === attacker.claim_code ? '0001' : '0000');
  const after = await signin('PQR', victim.claim_code);
  check(tenth.error === 'BAD_SIGNIN' && after.error === 'LOCKED', 'A9a: ten wrong codes lock the initials, and a right code from another player no longer clears them', JSON.stringify([tenth, after]).slice(0, 120));
  // A9b: eight wrong committee codes no longer lock the committee out.
  for (let i = 0; i < 8; i++) await one('select public.admin_verify($1) as r', ['WRONG-' + i]);
  check((await one('select public.admin_verify($1) as r', [CODE])).r === null, 'A9b: the committee still gets in after eight wrong codes from someone else');
  // A5: a school email has a length limit.
  let e5 = null;
  try { await q('select public.set_contact($1, $2, $3)', [victim.id, 'a@example.com', 'x'.repeat(130) + '@pbccork.ie']); } catch (e) { e5 = e.message; }
  check(e5 === 'BAD_SCHOOL_EMAIL', 'A5: a school email over 120 characters is refused', e5);
  // S6: open checkouts count towards the daily limit until paid or expired.
  const spender = (await one('select public.register_player($1, $2) as r', ['everyone', 'RST'])).r.id; // no games bought yet
  const spend = async (cents) => { try { await q('select public.spend_check($1, $2)', [spender, cents]); return 'ok'; } catch (e) { return e.message; } };
  await q('select public.note_checkout($1, $2, 1000)', ['cs_test_open_1', spender]);
  await q('select public.note_checkout($1, $2, 1000)', ['cs_test_open_2', spender]);
  check(await spend(200) === 'DAILY_LIMIT', 'S6: two open €10 checkouts leave no room for a third payment today');
  await q("update public.checkouts set created_at = now() - interval '40 minutes' where session_id = 'cs_test_open_2'");
  check(await spend(1000) === 'ok', 'S6: an expired checkout no longer counts');
  await q('select public.grant_credits($1, null, $2, $3, 7, 1000, $4, null, $5)', ['cs_test_open_1', spender, 'seven', 'eur', 'webhook']);
  check(await spend(1000) === 'ok' && await spend(1100) === 'DAILY_LIMIT', 'S6: a paid checkout counts once, as a payment');
  const open2 = (await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                           where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute') order by 1`)).map((r) => r.proname);
  check(JSON.stringify(open2) === JSON.stringify(['board', 'spot_prizes', 'stats']), 'still only three public functions after 0034', open2.join(','));
  check(!(await one("select has_table_privilege('anon', 'public.checkouts', 'select') as s")).s, 'the checkouts table is closed to the public key');

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('ERROR', e); process.exit(1); });
