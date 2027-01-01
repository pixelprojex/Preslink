-- 0033: ties settled by skill, and games that look too perfect marked for the committee.
--
-- 1. Each scored game keeps its three plays' points, best first (plays.lights). Written by submit_play, filled in
--    here for games scored before this migration.
-- 2. On every board a player's best game, and the order of the players, is decided by the game's score, then its
--    best play, then its second, then its third; only two games identical to the millisecond on all three plays
--    fall back to time, and the earlier one ranks higher. The committee page marks such a pair as level, so a
--    prize can be settled by a play-off.
-- 3. A game whose three plays are all within 2 ms of the line (each 963 or more), or that scores 940 or more, is
--    marked 'precise'. It still
--    counts; the committee page asks for a check before a prize is given (a winner can be asked to play a game in
--    front of the committee).
-- 4. The best single play is no longer a prize. With hundreds of players a single play of exactly 0 ms (999) is
--    all but certain, so that prize would end in a tie at 999 decided by who played most. spot_prizes() keeps its
--    shape and answers best_light with null.

alter table public.plays add column if not exists lights integer[];
alter table public.plays add column if not exists check_reason text;

-- A game's three plays, best first, worked out from its taps. null for a game saved without taps.
create or replace function public.play_lights(p_taps jsonb, p_rounds jsonb, p_speed_ms integer)
returns integer[]
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when p_taps is null or jsonb_typeof(p_taps) <> 'array' or p_rounds is null or jsonb_typeof(p_rounds) <> 'array'
      or jsonb_array_length(p_taps) = 0 or jsonb_array_length(p_rounds) = 0 then null
    else (select array_agg(s order by s desc)
            from (select public.round_score((p_taps->>i)::integer,
                                            (p_rounds->i->>'phase')::double precision,
                                            (p_rounds->i->>'target')::double precision,
                                            p_speed_ms) as s
                    from generate_series(0, least(jsonb_array_length(p_taps), jsonb_array_length(p_rounds)) - 1) as i) x)
  end;
$$;

-- Too good to pass without a look: every play within 2 ms, or a game of 940 or more.
create or replace function public.play_check(p_lights integer[])
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  -- Every play within 2 ms of the line, or a game of 940 or more (about 4 ms a play): both are rare for a person and
  -- easy for a script, with or without small random errors added. The committee sees "Check in person".
  select case when p_lights is not null and array_length(p_lights, 1) = 3
               and (p_lights[3] >= 963 or round((p_lights[1] + p_lights[2] + p_lights[3]) / 3.0) >= 940) then 'precise' end;
$$;

update public.plays
   set lights = public.play_lights(taps, rounds, speed_ms)
 where score is not null and lights is null;
update public.plays
   set check_reason = public.play_check(lights)
 where score is not null and check_reason is null and public.play_check(lights) is not null;

-- The board, with the game behind each row. campaign_board() and admin_winners() both read it, so the public
-- board, a player's rank and the committee's winners always agree.
create or replace function public.board_detail(p_role text default null, p_week date default null)
returns table(rank integer, player_id uuid, play_id uuid, score integer, achieved_at timestamptz, plays bigint,
              best_light integer, lights integer[], check_reason text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with scored as (
    select pl.id, pl.player_id, pl.score, pl.finished_at, pl.check_reason,
           coalesce(pl.lights, public.play_lights(pl.taps, pl.rounds, pl.speed_ms), array[pl.score]) as lt
      from public.plays pl
      join public.players p on p.id = pl.player_id
     where pl.score is not null and not pl.voided and not p.banned
       and (p_week is null or pl.week_start = p_week)
       and (p_role is null or p_role = 'everyone' or p.role::text = p_role)
  ),
  agg as (
    select s.player_id, count(*) as plays, max(s.lt[1]) as best_light
      from scored s
     group by s.player_id
  ),
  best as (
    select distinct on (s.player_id) s.id, s.player_id, s.score, s.finished_at, s.lt, s.check_reason
      from scored s
     order by s.player_id, s.score desc, coalesce(s.lt[1], -1) desc, coalesce(s.lt[2], -1) desc,
              coalesce(s.lt[3], -1) desc, s.finished_at asc
  )
  select (row_number() over (order by b.score desc, coalesce(b.lt[1], -1) desc, coalesce(b.lt[2], -1) desc,
                                      coalesce(b.lt[3], -1) desc, b.finished_at asc))::integer as rank,
         b.player_id, b.id, b.score, b.finished_at, a.plays, a.best_light, b.lt, b.check_reason
    from best b
    join agg a on a.player_id = b.player_id
   order by 1;
$$;

create or replace function public.campaign_board(p_role text default null, p_week date default null)
returns table(rank integer, player_id uuid, score integer, achieved_at timestamp with time zone, plays bigint, best_light integer)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select d.rank, d.player_id, d.score, d.achieved_at, d.plays, d.best_light
    from public.board_detail(p_role, p_week) d
   order by d.rank;
$$;

-- The spot prize: the best score on a player's first game, split by that game's plays, then time.
create or replace function public.first_games()
returns table(rank integer, player_id uuid, play_id uuid, score integer, achieved_at timestamptz, lights integer[], check_reason text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with firsts as (
    select distinct on (pl.player_id) pl.id, pl.player_id, pl.score, pl.finished_at, pl.check_reason,
           coalesce(pl.lights, public.play_lights(pl.taps, pl.rounds, pl.speed_ms), array[pl.score]) as lt
      from public.plays pl
      join public.players p on p.id = pl.player_id
     where pl.score is not null and not pl.voided and not p.banned
     order by pl.player_id, pl.started_at asc
  )
  select (row_number() over (order by f.score desc, coalesce(f.lt[1], -1) desc, coalesce(f.lt[2], -1) desc,
                                      coalesce(f.lt[3], -1) desc, f.finished_at asc))::integer,
         f.player_id, f.id, f.score, f.finished_at, f.lt, f.check_reason
    from firsts f
   order by 1;
$$;

create or replace function public.spot_prizes()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'best_light', null,
    'first_play', (select jsonb_build_object('tag', public.player_tag(p.id), 'initials', public.display_name(p.initials, p.suffix),
                                             'role', p.role::text, 'score', f.score, 'achieved_at', f.achieved_at, 'colour', p.colour)
                     from public.first_games() f join public.players p on p.id = f.player_id
                    where f.rank = 1)
  );
$$;

-- The top three of each prize, as the public site ranks them, with codes, emails and what to check:
-- 'level' when the game is identical to the next or previous place (a play-off settles it), 'precise' as play_check.
create or replace function public.admin_winners(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_err   text := public.admin_verify(p_code);
  v_slots jsonb;
begin
  if v_err is not null then return jsonb_build_object('error', v_err); end if;
  with ranked as (
    select 'everyone'::text as slot, d.rank, d.player_id, d.score, d.achieved_at, d.lights, d.check_reason
      from public.board_detail('everyone', null::date) d where d.rank <= 4
    union all
    select 'students', d.rank, d.player_id, d.score, d.achieved_at, d.lights, d.check_reason
      from public.board_detail('student', null::date) d where d.rank <= 4
    union all
    select 'teachers', d.rank, d.player_id, d.score, d.achieved_at, d.lights, d.check_reason
      from public.board_detail('teacher', null::date) d where d.rank <= 4
    union all
    select 'first_play', f.rank, f.player_id, f.score, f.achieved_at, f.lights, f.check_reason
      from public.first_games() f where f.rank <= 4
  ),
  marked as (
    select r.*,
           (   (lag(r.score)  over w = r.score and lag(r.lights)  over w = r.lights)
            or (lead(r.score) over w = r.score and lead(r.lights) over w = r.lights)) as level
      from ranked r
    window w as (partition by r.slot order by r.rank)
  )
  select jsonb_object_agg(g.slot, g.rows) into v_slots
    from (
      select m.slot, jsonb_agg(jsonb_build_object(
               'rank', m.rank, 'player_id', p.id, 'initials', public.display_name(p.initials, p.suffix), 'role', p.role::text,
               'score', m.score, 'achieved_at', m.achieved_at, 'lights', to_jsonb(m.lights),
               'level', coalesce(m.level, false), 'check', m.check_reason,
               'claim_code', p.claim_code, 'contact_email', p.contact_email, 'school_email', p.school_email,
               'banned', p.banned) order by m.rank) as rows
        from marked m
        join public.players p on p.id = m.player_id
       where m.rank <= 3
       group by m.slot
    ) g;
  v_slots := coalesce(v_slots, '{}'::jsonb);
  return jsonb_build_object(
    'everyone',   coalesce(v_slots->'everyone', '[]'::jsonb),
    'students',   coalesce(v_slots->'students', '[]'::jsonb),
    'teachers',   coalesce(v_slots->'teachers', '[]'::jsonb),
    'first_play', coalesce(v_slots->'first_play', '[]'::jsonb),
    'ends_on',    coalesce((select value from public.settings where key = 'ends_on'), ''),
    'closes_at',  public.campaign_close(),
    'prize_mode', case when (select value from public.settings where key = 'prize_mode') = 'honours' then 'honours' else 'prizes' end
  );
end;
$$;

-- submit_play as before (0030), and it now keeps the game's three plays and its check.
create or replace function public.submit_play(p_player_id uuid, p_play_id uuid, p_score integer, p_taps jsonb, p_client jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_play       public.plays;
  v_elapsed_ms double precision;
  v_tap        integer;
  v_sum        integer := 0;
  v_scores     integer[] := '{}';
  v_lights     integer[];
  v_expected   integer;
  v_week       date;
  v_best       integer;
  v_rank       integer;
  v_rank_all   integer;
  v_credits    integer;
  v_role       public.player_role;
  v_close      timestamptz := public.campaign_close();
  i            integer;
begin
  select * into v_play from public.plays where id = p_play_id and player_id = p_player_id for update;
  if not found then raise exception 'PLAY_NOT_FOUND'; end if;
  if v_play.voided then raise exception 'PLAY_VOID'; end if;
  if v_play.score is not null then raise exception 'ALREADY_SCORED'; end if;
  if v_play.rounds is null then raise exception 'PLAY_VOID'; end if;
  -- A play started before the close may be finished within the hour after it; nothing later counts.
  if v_close is not null and (v_play.started_at >= v_close or now() >= v_close + interval '1 hour') then
    raise exception 'CLOSED';
  end if;
  if p_score is null or p_score < 0 or p_score > 1000 then raise exception 'BAD_SCORE'; end if;
  if p_taps is null or jsonb_typeof(p_taps) <> 'array' or jsonb_array_length(p_taps) <> 3 then raise exception 'BAD_TAP'; end if;

  for i in 0..2 loop
    if jsonb_typeof(p_taps->i) <> 'number' then raise exception 'BAD_TAP'; end if;
    v_tap := (p_taps->>i)::integer;
    if v_tap < 60 or v_tap > 120000 then raise exception 'BAD_TAP'; end if;
    v_sum := v_sum + v_tap;
    v_scores := v_scores || public.round_score(v_tap, (v_play.rounds->i->>'phase')::double precision,
                                               (v_play.rounds->i->>'target')::double precision, v_play.speed_ms);
  end loop;

  -- The three sweeps ran one after another, after the play was handed out: they cannot add up to more time than
  -- has really passed. The second allows for a phone's timing offset (up to 80 ms a light) and rounding.
  v_elapsed_ms := extract(epoch from (now() - v_play.started_at)) * 1000;
  if v_sum > v_elapsed_ms + 1000 then raise exception 'BAD_TAP'; end if;

  -- The server's own number is the score. The browser shows this one, whatever it worked out itself.
  v_expected := round((v_scores[1] + v_scores[2] + v_scores[3])::numeric / 3)::integer;
  select array_agg(s order by s desc) into v_lights from unnest(v_scores) as s;

  v_week := public.dublin_week_start(now());
  update public.plays
     set score = v_expected, taps = p_taps, tap_ms = (p_taps->>0)::integer, finished_at = now(), week_start = v_week,
         client = p_client, lights = v_lights, check_reason = public.play_check(v_lights)
   where id = p_play_id;

  select credits, role into v_credits, v_role from public.players where id = p_player_id;
  select max(score) into v_best from public.plays
   where player_id = p_player_id and score is not null and not voided;
  select b.rank into v_rank from public.campaign_board(v_role::text) b where b.player_id = p_player_id;
  select b.rank into v_rank_all from public.campaign_board('everyone') b where b.player_id = p_player_id;

  return jsonb_build_object(
    'score', v_expected,
    'rounds', to_jsonb(v_scores),
    'best', v_best,
    'best_this_week', v_best,
    'best_light', greatest(v_scores[1], v_scores[2], v_scores[3]),
    'rank', v_rank,
    'rank_all', v_rank_all,
    'credits', v_credits,
    'week_start', v_week
  );
end;
$$;

revoke execute on function public.play_lights(jsonb, jsonb, integer) from public, anon, authenticated;
revoke execute on function public.play_check(integer[]) from public, anon, authenticated;
revoke execute on function public.board_detail(text, date) from public, anon, authenticated;
revoke execute on function public.first_games() from public, anon, authenticated;
revoke execute on function public.campaign_board(text, date) from public, anon, authenticated;
revoke execute on function public.admin_winners(text) from public, anon, authenticated;
revoke execute on function public.submit_play(uuid, uuid, integer, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.play_lights(jsonb, jsonb, integer) to service_role;
grant execute on function public.play_check(integer[]) to service_role;
grant execute on function public.board_detail(text, date) to service_role;
grant execute on function public.first_games() to service_role;
grant execute on function public.campaign_board(text, date) to service_role;
grant execute on function public.admin_winners(text) to service_role;
grant execute on function public.submit_play(uuid, uuid, integer, jsonb, jsonb) to service_role;
grant execute on function public.spot_prizes() to anon, authenticated, service_role;
