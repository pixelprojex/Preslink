-- 0034: fixes from the security review of 1 January 2027 (the attacks Nosca was tried against, tried here).
--
-- A9a  Guessing a sign-in code. The count of wrong codes is kept per set of initials, and a right code used to clear
--      it, so someone could give their own player the same initials, guess four times, sign in as themselves to clear
--      the count, and go on. A right code no longer clears it; wrong codes age out after a day without one. The lock
--      comes at 10 wrong codes (was 5) and doubles each time, up to 16 hours, so a real player who mistypes is rarely
--      held up while guessing all 10,000 codes would take months. The API adds a count per internet connection.
-- A9b  Locking the committee out. Eight wrong committee codes from anyone locked everyone out for 15 minutes. The
--      shared ceiling is now 200; the API stops one connection after 8.
-- S6   Open checkouts. The spending limits counted only finished payments, and a Stripe checkout stayed open for a day,
--      so several checkouts opened at once could all be paid. Each checkout is now noted when it opens (the API also
--      makes it expire after 30 minutes), and the limits count the open ones too.
-- A5   A school email had no length limit. Now 120 characters, as for the other email.

create or replace function public.note_signin_attempt(p_scope text, p_ok boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_ok then return; end if; -- a right code clears nothing: the count belongs to the initials, not to one player
  insert into public.auth_attempts (scope, fails, updated_at) values (p_scope, 1, now())
  on conflict (scope) do update
    set fails   = case when public.auth_attempts.updated_at < now() - interval '1 day' then 1 else public.auth_attempts.fails + 1 end,
        strikes = case when public.auth_attempts.updated_at < now() - interval '1 day' then 0 else public.auth_attempts.strikes end,
        updated_at = now();
  update public.auth_attempts
     set locked_until = now() + interval '15 minutes' * power(2, least(strikes, 6)),
         strikes = strikes + 1,
         fails = 0
   where scope = p_scope and fails >= 10;
end;
$$;

create or replace function public.signin_player(p_initials text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_raw text := upper(trim(coalesce(p_initials, '')));
  v_initials text := split_part(v_raw, '#', 1);
  v_suffix integer := nullif(split_part(v_raw, '#', 2), '')::integer;
  v_scope text;
  v_id uuid;
begin
  if v_initials !~ '^[A-Z]{2,3}$' then
    raise exception 'BAD_INITIALS';
  end if;
  v_scope := 'signin:' || v_initials;
  perform public.check_locked(v_scope);
  select id into v_id from public.players
   where initials = v_initials and claim_code = regexp_replace(coalesce(p_code, ''), '\D', '', 'g')
     and (v_suffix is null or suffix = v_suffix)
   order by suffix limit 1;
  if v_id is null then
    perform public.note_signin_attempt(v_scope, false);
    return jsonb_build_object('error', 'BAD_SIGNIN');
  end if;
  return public.me_player(v_id);
end;
$$;

create or replace function public.admin_verify(p_code text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_hash  text;
  v_until timestamptz;
begin
  select locked_until into v_until from public.auth_attempts where scope = 'admin';
  if v_until is not null and v_until > now() then
    return 'LOCKED';
  end if;
  select value into v_hash from public.settings where key = 'admin_code_hash';
  if v_hash is null or v_hash = '' then
    return 'ADMIN_NOT_SET';
  end if;
  if coalesce(p_code, '') = '' or encode(sha256(convert_to(p_code, 'UTF8')), 'hex') <> v_hash then
    perform public.note_attempt('admin', false, 200, interval '15 minutes');
    return 'BAD_ADMIN';
  end if;
  perform public.note_attempt('admin', true, 200, interval '15 minutes');
  return null;
end;
$$;

create or replace function public.set_contact(p_id uuid, p_email text, p_school_email text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_email  text := regexp_replace(lower(coalesce(p_email, '')), '\s', '', 'g');
  v_school text := regexp_replace(lower(coalesce(p_school_email, '')), '\s', '', 'g');
  v_role   public.player_role;
begin
  if not exists (select 1 from public.players where id = p_id) then
    raise exception 'PLAYER_NOT_FOUND';
  end if;
  if v_email !~ '^[^@]+@[^@]+\.[^@]+$' or length(v_email) > 120 then
    raise exception 'BAD_EMAIL';
  end if;
  if length(v_school) > 120 then
    raise exception 'BAD_SCHOOL_EMAIL';
  end if;
  if v_school = '' and v_email ~ '@(pbccork\.ie|pbc-cork\.ie)$' then
    v_school := v_email;
  end if;
  if v_school <> '' then
    if v_school ~ '^[^@]+@pbccork\.ie$' then
      v_role := 'student';
    elsif v_school ~ '^[^@]+@pbc-cork\.ie$' then
      v_role := 'teacher';
    else
      raise exception 'BAD_SCHOOL_EMAIL';
    end if;
    update public.players set contact_email = v_email, role = v_role, school_email = v_school, last_seen_at = now() where id = p_id;
  else
    update public.players set contact_email = v_email, last_seen_at = now() where id = p_id;
  end if;
  return public.me_player(p_id);
end;
$$;

-- Checkouts opened and not yet paid: they count towards the spending limits until paid or 31 minutes old (a Stripe
-- checkout from this API expires after 30).
create table if not exists public.checkouts (
  session_id   text primary key,
  player_id    uuid not null,
  amount_cents integer not null,
  created_at   timestamptz not null default now()
);
alter table public.checkouts enable row level security;
revoke all on table public.checkouts from public, anon, authenticated;
grant all on table public.checkouts to service_role;
create index if not exists checkouts_player_idx on public.checkouts (player_id, created_at);

create or replace function public.note_checkout(p_session_id text, p_player_id uuid, p_amount_cents integer)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  insert into public.checkouts (session_id, player_id, amount_cents)
  values (p_session_id, p_player_id, greatest(0, coalesce(p_amount_cents, 0)))
  on conflict (session_id) do nothing;
$$;

create or replace function public.open_checkout_cents(p_player_id uuid)
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(sum(c.amount_cents), 0)::integer
    from public.checkouts c
   where c.player_id = p_player_id
     and c.created_at > now() - interval '31 minutes'
     and not exists (select 1 from public.payments y where y.stripe_session_id = c.session_id);
$$;

create or replace function public.spend_check(p_player_id uuid, p_amount_cents integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v      jsonb;
  v_open integer;
begin
  if not exists (select 1 from public.players where id = p_player_id) then
    raise exception 'PLAYER_NOT_FOUND';
  end if;
  if now() >= public.campaign_close() then
    raise exception 'CLOSED';
  end if;
  v := public.player_spend(p_player_id);
  v_open := public.open_checkout_cents(p_player_id);
  if (v->>'spent_today_cents')::integer + v_open + coalesce(p_amount_cents, 0) > (v->>'daily_cap_cents')::integer then
    raise exception 'DAILY_LIMIT';
  end if;
  if (v->>'spent_cents')::integer + v_open + coalesce(p_amount_cents, 0) > (v->>'campaign_cap_cents')::integer then
    raise exception 'SPEND_LIMIT';
  end if;
  return v;
end;
$$;

revoke execute on function public.note_signin_attempt(text, boolean) from public, anon, authenticated;
revoke execute on function public.signin_player(text, text) from public, anon, authenticated;
revoke execute on function public.admin_verify(text) from public, anon, authenticated;
revoke execute on function public.set_contact(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.note_checkout(text, uuid, integer) from public, anon, authenticated;
revoke execute on function public.open_checkout_cents(uuid) from public, anon, authenticated;
revoke execute on function public.spend_check(uuid, integer) from public, anon, authenticated;
grant execute on function public.note_signin_attempt(text, boolean) to service_role;
grant execute on function public.signin_player(text, text) to service_role;
grant execute on function public.admin_verify(text) to service_role;
grant execute on function public.set_contact(uuid, text, text) to service_role;
grant execute on function public.note_checkout(text, uuid, integer) to service_role;
grant execute on function public.open_checkout_cents(uuid) to service_role;
grant execute on function public.spend_check(uuid, integer) to service_role;
