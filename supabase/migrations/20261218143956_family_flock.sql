-- DoseDuck milestone 3: the family "flock" and missed-dose alerts.
--
-- How an alert travels (no Edge Functions, no cron, no SMS):
--   1. The patient's phone knows whether Taken was tapped. If a dose is still open
--      `caregiver_alert_minutes` after its time, the phone calls `device_report`
--      (from the native alarm, even with the app closed) or `report_missed_dose`
--      (from the app).
--   2. That inserts a row in `missed_dose_alerts`, which sends one request to the free
--      Expo push service through pg_net, straight from the database.
--   3. If the dose is marked taken later, the family gets a "took it now" follow-up.
-- So the server only does work when a dose is actually missed.

create extension if not exists pg_net with schema extensions;

-- Internal helpers live in a schema the API does not expose.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Profile settings
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column caregiver_alert_minutes smallint not null default 45
    check (caregiver_alert_minutes between 15 and 240),
  -- IANA name such as "Asia/Karachi", set by the app, used to write the dose time in alerts.
  add column time_zone text check (char_length(time_zone) <= 64);

grant update (caregiver_alert_minutes, time_zone) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Flock links: one row per patient / caregiver pair (or a pending invite)
-- ---------------------------------------------------------------------------
create type public.flock_share as enum ('missed_only', 'full');

create table public.flock_links (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users (id) on delete cascade,
  caregiver_id uuid references auth.users (id) on delete cascade,
  -- Set while the invite waits; cleared when someone joins.
  invite_code text unique check (invite_code ~ '^[A-Z2-9]{6}$'),
  invite_expires_at timestamptz,
  -- Chosen by the patient: what the caregiver may see.
  share public.flock_share not null default 'missed_only',
  -- Chosen by the caregiver: mute alerts, and what to call the patient ("Ammi").
  alerts_enabled boolean not null default true,
  nickname text check (char_length(nickname) <= 40),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  constraint flock_links_not_self check (caregiver_id is distinct from patient_id),
  constraint flock_links_state check (
    (caregiver_id is null and accepted_at is null and invite_code is not null)
    or (caregiver_id is not null and accepted_at is not null and invite_code is null)
  ),
  constraint flock_links_one_per_pair unique (patient_id, caregiver_id)
);

create index flock_links_patient_idx on public.flock_links (patient_id);
create index flock_links_caregiver_idx on public.flock_links (caregiver_id);

alter table public.flock_links enable row level security;

create policy "Flock members read their links" on public.flock_links
  for select to authenticated
  using ((select auth.uid()) in (patient_id, caregiver_id));
create policy "Either side can end a link" on public.flock_links
  for delete to authenticated
  using ((select auth.uid()) in (patient_id, caregiver_id));
-- Links are created and changed only through the functions below.
revoke insert, update on public.flock_links from anon, authenticated;

-- Caregivers with "full" sharing can read the patient's medicines and doses.
create or replace function private.is_full_caregiver_of(p_patient uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.flock_links
    where patient_id = p_patient
      and caregiver_id = (select auth.uid())
      and accepted_at is not null
      and share = 'full'
  );
$$;

grant usage on schema private to authenticated;
revoke execute on function private.is_full_caregiver_of(uuid) from public, anon;
grant execute on function private.is_full_caregiver_of(uuid) to authenticated;

create policy "Caregivers read shared medicines" on public.medicines
  for select to authenticated using (private.is_full_caregiver_of(user_id));
create policy "Caregivers read shared schedules" on public.schedules
  for select to authenticated using (private.is_full_caregiver_of(user_id));
create policy "Caregivers read shared dose logs" on public.dose_logs
  for select to authenticated using (private.is_full_caregiver_of(user_id));

-- ---------------------------------------------------------------------------
-- Push tokens (Expo push tokens of caregiver phones)
-- ---------------------------------------------------------------------------
create table public.push_tokens (
  token text primary key
    check (char_length(token) <= 200 and token ~ '^Expo(nent)?PushToken\[[^\]]+\]$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text check (platform in ('android', 'ios')),
  updated_at timestamptz not null default now()
);

create index push_tokens_user_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;
create policy "Users read own push tokens" on public.push_tokens
  for select to authenticated using ((select auth.uid()) = user_id);
revoke insert, update, delete on public.push_tokens from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Missed-dose alerts
-- ---------------------------------------------------------------------------
create table public.missed_dose_alerts (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users (id) on delete cascade,
  medicine_id uuid not null references public.medicines (id) on delete cascade,
  scheduled_for timestamptz not null,
  -- Copied from the medicine so "only missed doses" caregivers can read it.
  medicine_label text not null check (char_length(medicine_label) <= 200),
  created_at timestamptz not null default now(),
  taken_at timestamptz,
  constraint missed_dose_alerts_one_per_dose unique (medicine_id, scheduled_for)
);

create index missed_dose_alerts_patient_idx
  on public.missed_dose_alerts (patient_id, scheduled_for desc);

alter table public.missed_dose_alerts enable row level security;
create policy "Patients and their caregivers read alerts" on public.missed_dose_alerts
  for select to authenticated
  using (
    (select auth.uid()) = patient_id
    or exists (
      select 1 from public.flock_links fl
      where fl.patient_id = missed_dose_alerts.patient_id
        and fl.caregiver_id = (select auth.uid())
        and fl.accepted_at is not null
    )
  );
revoke insert, update, delete on public.missed_dose_alerts from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Device keys: let the native alarm report with the app closed
-- A random key per phone, stored only as a hash. It can log the owner's doses
-- and report missed ones, nothing else, and is removed at sign-out.
-- ---------------------------------------------------------------------------
create table private.device_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  key_hash bytea not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index device_keys_user_idx on private.device_keys (user_id);

create table private.flock_join_failures (
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index flock_join_failures_user_idx on private.flock_join_failures (user_id, at);

-- ---------------------------------------------------------------------------
-- Sending pushes
-- ---------------------------------------------------------------------------
create or replace function private.alert_text(
  p_language text,
  p_kind text,
  p_who text,
  p_medicine text,
  p_time text
)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case p_language
    when 'ur' then case p_kind
      when 'missed' then jsonb_build_object(
        'title', p_who || ' کی دوا رہ گئی',
        'body', p_time || ' والی ' || p_medicine || ' ابھی تک نہیں لی گئی۔')
      else jsonb_build_object(
        'title', p_who || ' نے دوا لے لی',
        'body', p_time || ' والی ' || p_medicine || ' اب لے لی گئی ہے۔')
      end
    when 'hi' then case p_kind
      when 'missed' then jsonb_build_object(
        'title', p_who || ' की दवा छूट गई',
        'body', p_time || ' वाली ' || p_medicine || ' अभी तक नहीं ली गई।')
      else jsonb_build_object(
        'title', p_who || ' ने दवा ले ली',
        'body', p_time || ' वाली ' || p_medicine || ' अब ले ली गई है।')
      end
    when 'ar' then case p_kind
      when 'missed' then jsonb_build_object(
        'title', 'جرعة فائتة: ' || p_who,
        'body', 'لم يتم تسجيل تناول ' || p_medicine || ' المقرر الساعة ' || p_time || ' حتى الآن.')
      else jsonb_build_object(
        'title', 'تم تناول الجرعة: ' || p_who,
        'body', 'تم تسجيل تناول ' || p_medicine || ' (موعده ' || p_time || ').')
      end
    when 'es' then case p_kind
      when 'missed' then jsonb_build_object(
        'title', p_who || ' no ha tomado una dosis',
        'body', p_medicine || ' tocaba a las ' || p_time || ' y aún no está marcada como tomada.')
      else jsonb_build_object(
        'title', p_who || ' ya tomó su dosis',
        'body', p_medicine || ' (de las ' || p_time || ') ya está marcada como tomada.')
      end
    else case p_kind
      when 'missed' then jsonb_build_object(
        'title', p_who || ' hasn''t taken a dose',
        'body', p_medicine || ' was due at ' || p_time || ' and isn''t marked as taken yet.')
      else jsonb_build_object(
        'title', p_who || ' took the dose',
        'body', p_medicine || ' (due ' || p_time || ') is now marked as taken.')
      end
  end;
$$;

create or replace function private.default_who(p_language text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_language
    when 'ur' then 'آپ کے گھر والے'
    when 'hi' then 'आपके परिवार के सदस्य'
    when 'ar' then 'أحد أفراد عائلتك'
    when 'es' then 'Tu familiar'
    else 'Your family member'
  end;
$$;

-- The dose time in the patient's time zone, e.g. "9:00 PM" or "21:00".
create or replace function private.dose_time_label(p_at timestamptz, p_zone text, p_language text)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_local timestamp;
begin
  begin
    v_local := p_at at time zone coalesce(nullif(p_zone, ''), 'UTC');
  exception when others then
    v_local := p_at at time zone 'UTC';
  end;
  if p_language in ('en', 'es') then
    return to_char(v_local, 'FMHH12:MI AM');
  end if;
  return to_char(v_local, 'HH24:MI');
end;
$$;

-- Send one push per caregiver phone. p_kind is 'missed' or 'taken'.
create or replace function private.notify_caregivers(p_alert_id uuid, p_kind text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alert public.missed_dose_alerts;
  v_zone text;
  v_patient_name text;
  v_messages jsonb;
begin
  select * into v_alert from public.missed_dose_alerts where id = p_alert_id;
  if not found then
    return 0;
  end if;

  select time_zone, nullif(btrim(display_name), '') into v_zone, v_patient_name
  from public.profiles where id = v_alert.patient_id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'to', pt.token,
      'sound', 'default',
      'priority', 'high',
      'channelId', 'family-alerts',
      'data', jsonb_build_object(
        'type', case p_kind when 'missed' then 'missed_dose' else 'dose_taken' end,
        'linkId', fl.id,
        'alertId', v_alert.id
      )
    ) || private.alert_text(
      cp.language,
      p_kind,
      coalesce(nullif(btrim(fl.nickname), ''), v_patient_name, private.default_who(cp.language)),
      v_alert.medicine_label,
      private.dose_time_label(v_alert.scheduled_for, v_zone, cp.language)
    )
  ), '[]'::jsonb)
  into v_messages
  from public.flock_links fl
  join public.profiles cp on cp.id = fl.caregiver_id
  join public.push_tokens pt on pt.user_id = fl.caregiver_id
  where fl.patient_id = v_alert.patient_id
    and fl.accepted_at is not null
    and fl.alerts_enabled;

  if jsonb_array_length(v_messages) = 0 then
    return 0;
  end if;

  -- Queued now, sent by pg_net after this transaction commits.
  perform net.http_post(
    url := 'https://exp.host/--/api/v2/push/send',
    body := v_messages,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json')
  );
  return jsonb_array_length(v_messages);
end;
$$;

-- ---------------------------------------------------------------------------
-- Logging doses (shared by the app and the native alarm)
-- ---------------------------------------------------------------------------
create or replace function private.log_dose_for(
  p_user uuid,
  p_medicine_id uuid,
  p_schedule_id uuid,
  p_scheduled_for timestamptz,
  p_status public.dose_status,
  p_skip_reason text
)
returns public.dose_logs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous public.dose_status;
  v_log public.dose_logs;
begin
  if p_user is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if not exists (select 1 from public.medicines where id = p_medicine_id and user_id = p_user) then
    raise exception 'Medicine not found' using errcode = 'P0002';
  end if;
  if p_schedule_id is not null and not exists (
    select 1 from public.schedules where id = p_schedule_id and medicine_id = p_medicine_id
  ) then
    p_schedule_id := null;
  end if;

  select status into v_previous
  from public.dose_logs
  where medicine_id = p_medicine_id and scheduled_for = p_scheduled_for;

  insert into public.dose_logs (user_id, medicine_id, schedule_id, scheduled_for, status, skip_reason)
  values (p_user, p_medicine_id, p_schedule_id, p_scheduled_for, p_status, left(p_skip_reason, 200))
  on conflict (medicine_id, scheduled_for) do update
    set status = excluded.status,
        skip_reason = excluded.skip_reason,
        schedule_id = coalesce(excluded.schedule_id, public.dose_logs.schedule_id),
        logged_at = now()
  returning * into v_log;

  -- Count down pills only the first time a dose becomes "taken".
  if p_status = 'taken' and v_previous is distinct from 'taken' then
    update public.medicines
    set pill_count = greatest(pill_count - 1, 0)
    where id = p_medicine_id and pill_count is not null;
  elsif v_previous = 'taken' and p_status <> 'taken' then
    update public.medicines
    set pill_count = pill_count + 1
    where id = p_medicine_id and pill_count is not null;
  end if;

  return v_log;
end;
$$;

-- Same arguments and result as before; now shared with the native alarm's path.
create or replace function public.log_dose(
  p_medicine_id uuid,
  p_schedule_id uuid,
  p_scheduled_for timestamptz,
  p_status public.dose_status,
  p_skip_reason text default null
)
returns public.dose_logs
language sql
security definer
set search_path = ''
as $$
  select * from private.log_dose_for(
    (select auth.uid()), p_medicine_id, p_schedule_id, p_scheduled_for, p_status, p_skip_reason
  );
$$;

revoke execute on function public.log_dose(uuid, uuid, timestamptz, public.dose_status, text) from public, anon;
grant execute on function public.log_dose(uuid, uuid, timestamptz, public.dose_status, text) to authenticated;

-- When a dose that raised an alert is taken, tell the family.
create or replace function private.on_dose_taken()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alert_id uuid;
begin
  update public.missed_dose_alerts
  set taken_at = now()
  where medicine_id = new.medicine_id
    and scheduled_for = new.scheduled_for
    and taken_at is null
  returning id into v_alert_id;

  if v_alert_id is not null then
    perform private.notify_caregivers(v_alert_id, 'taken');
  end if;
  return new;
end;
$$;

create trigger dose_logs_taken_after_alert
  after insert or update of status on public.dose_logs
  for each row
  when (new.status = 'taken')
  execute function private.on_dose_taken();

-- ---------------------------------------------------------------------------
-- Reporting a missed dose
-- ---------------------------------------------------------------------------
create or replace function private.report_missed_for(
  p_user uuid,
  p_medicine_id uuid,
  p_scheduled_for timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_medicine public.medicines;
  v_alert_id uuid;
begin
  select * into v_medicine from public.medicines where id = p_medicine_id and user_id = p_user;
  if not found then
    raise exception 'Medicine not found' using errcode = 'P0002';
  end if;

  -- Only doses from the last day and a half, never future ones.
  if p_scheduled_for > now() + interval '5 minutes' or p_scheduled_for < now() - interval '36 hours' then
    return null;
  end if;

  -- Nobody to tell.
  if not exists (
    select 1 from public.flock_links
    where patient_id = p_user and accepted_at is not null and alerts_enabled
  ) then
    return null;
  end if;

  -- Already taken or skipped (skips never alert the family).
  if exists (
    select 1 from public.dose_logs
    where medicine_id = p_medicine_id
      and scheduled_for = p_scheduled_for
      and status in ('taken', 'skipped')
  ) then
    return null;
  end if;

  insert into public.missed_dose_alerts (patient_id, medicine_id, scheduled_for, medicine_label)
  values (
    p_user,
    p_medicine_id,
    p_scheduled_for,
    left(v_medicine.name || coalesce(' ' || nullif(btrim(v_medicine.strength), ''), ''), 200)
  )
  on conflict (medicine_id, scheduled_for) do nothing
  returning id into v_alert_id;

  if v_alert_id is not null then
    perform private.notify_caregivers(v_alert_id, 'missed');
  end if;
  return v_alert_id;
end;
$$;

-- From the app (signed in).
create or replace function public.report_missed_dose(p_medicine_id uuid, p_scheduled_for timestamptz)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select private.report_missed_for((select auth.uid()), p_medicine_id, p_scheduled_for);
$$;

-- ---------------------------------------------------------------------------
-- Device keys
-- ---------------------------------------------------------------------------
create or replace function public.register_device_key()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_key text;
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  v_key := encode(extensions.gen_random_bytes(32), 'hex');
  insert into private.device_keys (user_id, key_hash)
  values (v_user, extensions.digest(v_key, 'sha256'));
  -- Keep the five newest phones.
  delete from private.device_keys
  where user_id = v_user
    and id not in (
      select id from private.device_keys where user_id = v_user order by created_at desc limit 5
    );
  return v_key;
end;
$$;

create or replace function public.revoke_device_key(p_key text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.device_keys where key_hash = extensions.digest(p_key, 'sha256');
$$;

-- Called by the native alarm with the app closed (no user session, only the device key).
-- p_kind: 'taken', 'skipped' or 'missed'.
create or replace function public.device_report(
  p_device_key text,
  p_kind text,
  p_medicine_id uuid,
  p_schedule_id uuid,
  p_scheduled_for timestamptz,
  p_skip_reason text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if p_device_key is null or char_length(p_device_key) <> 64 then
    raise exception 'Unknown device' using errcode = '28000';
  end if;
  update private.device_keys
  set last_used_at = now()
  where key_hash = extensions.digest(p_device_key, 'sha256')
  returning user_id into v_user;
  if v_user is null then
    raise exception 'Unknown device' using errcode = '28000';
  end if;

  if p_kind in ('taken', 'skipped') then
    perform private.log_dose_for(
      v_user, p_medicine_id, p_schedule_id, p_scheduled_for, p_kind::public.dose_status, p_skip_reason
    );
    return 'logged';
  elsif p_kind = 'missed' then
    return case when private.report_missed_for(v_user, p_medicine_id, p_scheduled_for) is null
      then 'ignored' else 'alerted' end;
  end if;
  raise exception 'Unknown report' using errcode = '22023';
end;
$$;

-- ---------------------------------------------------------------------------
-- Push token registration
-- ---------------------------------------------------------------------------
create or replace function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  -- A phone that changed hands moves to the new account.
  insert into public.push_tokens (token, user_id, platform)
  values (p_token, v_user, p_platform)
  on conflict (token) do update
    set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
  delete from public.push_tokens
  where user_id = v_user
    and token not in (
      select token from public.push_tokens where user_id = v_user order by updated_at desc limit 5
    );
end;
$$;

create or replace function public.unregister_push_token(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_tokens where token = p_token and user_id = (select auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Flock management
-- ---------------------------------------------------------------------------
create or replace function public.create_flock_invite(p_share public.flock_share default 'missed_only')
returns public.flock_links
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_code text;
  v_bytes bytea;
  v_link public.flock_links;
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  delete from public.flock_links
  where patient_id = v_user and caregiver_id is null and invite_expires_at < now();
  if (select count(*) from public.flock_links where patient_id = v_user and caregiver_id is null) >= 5 then
    raise exception 'You already have 5 open invites. Cancel one first.' using errcode = 'P0001';
  end if;

  loop
    v_bytes := extensions.gen_random_bytes(6);
    v_code := '';
    for i in 0..5 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 31) + 1, 1);
    end loop;
    begin
      insert into public.flock_links (patient_id, invite_code, invite_expires_at, share)
      values (v_user, v_code, now() + interval '3 days', coalesce(p_share, 'missed_only'))
      returning * into v_link;
      exit;
    exception when unique_violation then
      -- Try another code.
    end;
  end loop;
  return v_link;
end;
$$;

-- Returns 'joined', 'not_found', 'expired', 'own_code', 'already' or 'too_many'.
create or replace function public.join_flock(p_code text, p_nickname text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_link public.flock_links;
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if (
    select count(*) from private.flock_join_failures
    where user_id = v_user and at > now() - interval '1 hour'
  ) >= 10 then
    return 'too_many';
  end if;

  select * into v_link from public.flock_links
  where invite_code = upper(btrim(p_code)) and caregiver_id is null
  for update;
  if not found then
    insert into private.flock_join_failures (user_id) values (v_user);
    return 'not_found';
  end if;
  if v_link.invite_expires_at < now() then
    return 'expired';
  end if;
  if v_link.patient_id = v_user then
    return 'own_code';
  end if;
  if exists (
    select 1 from public.flock_links where patient_id = v_link.patient_id and caregiver_id = v_user
  ) then
    return 'already';
  end if;

  update public.flock_links
  set caregiver_id = v_user,
      accepted_at = now(),
      invite_code = null,
      invite_expires_at = null,
      nickname = nullif(left(btrim(p_nickname), 40), '')
  where id = v_link.id;
  return 'joined';
end;
$$;

-- The patient decides what a caregiver sees.
create or replace function public.set_flock_share(p_link_id uuid, p_share public.flock_share)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.flock_links set share = p_share
  where id = p_link_id and patient_id = (select auth.uid());
  if not found then
    raise exception 'Link not found' using errcode = 'P0002';
  end if;
end;
$$;

-- The caregiver mutes alerts or renames the patient.
create or replace function public.set_flock_caregiver_prefs(
  p_link_id uuid,
  p_alerts_enabled boolean,
  p_nickname text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.flock_links
  set alerts_enabled = coalesce(p_alerts_enabled, alerts_enabled),
      nickname = nullif(left(btrim(p_nickname), 40), '')
  where id = p_link_id and caregiver_id = (select auth.uid());
  if not found then
    raise exception 'Link not found' using errcode = 'P0002';
  end if;
end;
$$;

-- Everyone in my flock, with the other person's display name.
create or replace function public.my_flock()
returns table (
  link_id uuid,
  role text,
  other_user_id uuid,
  other_name text,
  share public.flock_share,
  alerts_enabled boolean,
  nickname text,
  invite_code text,
  invite_expires_at timestamptz,
  accepted_at timestamptz,
  created_at timestamptz,
  other_has_push boolean,
  -- How long the patient waits before alerting (their setting).
  alert_minutes smallint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    fl.id,
    case when fl.patient_id = (select auth.uid()) then 'patient' else 'caregiver' end,
    case when fl.patient_id = (select auth.uid()) then fl.caregiver_id else fl.patient_id end,
    p.display_name,
    fl.share,
    fl.alerts_enabled,
    fl.nickname,
    fl.invite_code,
    fl.invite_expires_at,
    fl.accepted_at,
    fl.created_at,
    exists (
      select 1 from public.push_tokens pt
      where pt.user_id = case when fl.patient_id = (select auth.uid()) then fl.caregiver_id else fl.patient_id end
    ),
    pp.caregiver_alert_minutes
  from public.flock_links fl
  left join public.profiles p
    on p.id = case when fl.patient_id = (select auth.uid()) then fl.caregiver_id else fl.patient_id end
  join public.profiles pp on pp.id = fl.patient_id
  where (select auth.uid()) in (fl.patient_id, fl.caregiver_id)
    and (fl.caregiver_id is not null or fl.invite_expires_at > now())
  order by fl.created_at;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_full_caregiver_of(uuid) to authenticated;

revoke execute on function public.report_missed_dose(uuid, timestamptz) from public, anon;
revoke execute on function public.register_device_key() from public, anon;
revoke execute on function public.revoke_device_key(text) from public, anon;
revoke execute on function public.register_push_token(text, text) from public, anon;
revoke execute on function public.unregister_push_token(text) from public, anon;
revoke execute on function public.create_flock_invite(public.flock_share) from public, anon;
revoke execute on function public.join_flock(text, text) from public, anon;
revoke execute on function public.set_flock_share(uuid, public.flock_share) from public, anon;
revoke execute on function public.set_flock_caregiver_prefs(uuid, boolean, text) from public, anon;
revoke execute on function public.my_flock() from public, anon;
revoke execute on function public.device_report(text, text, uuid, uuid, timestamptz, text) from public;

grant execute on function public.report_missed_dose(uuid, timestamptz) to authenticated;
grant execute on function public.register_device_key() to authenticated;
grant execute on function public.revoke_device_key(text) to anon, authenticated;
grant execute on function public.register_push_token(text, text) to authenticated;
grant execute on function public.unregister_push_token(text) to authenticated;
grant execute on function public.create_flock_invite(public.flock_share) to authenticated;
grant execute on function public.join_flock(text, text) to authenticated;
grant execute on function public.set_flock_share(uuid, public.flock_share) to authenticated;
grant execute on function public.set_flock_caregiver_prefs(uuid, boolean, text) to authenticated;
grant execute on function public.my_flock() to authenticated;
-- The native alarm has no session, so it calls with the publishable key and its device key.
grant execute on function public.device_report(text, text, uuid, uuid, timestamptz, text) to anon, authenticated;
