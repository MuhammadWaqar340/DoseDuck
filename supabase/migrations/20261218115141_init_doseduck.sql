-- DoseDuck: initial schema
-- Profiles, medicines, schedules and dose logs, each owned by one user and
-- protected by Row Level Security. Caregiver ("flock") sharing comes later.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.dosey_tone as enum ('cheerful', 'calm', 'strict');
create type public.voice_mode as enum ('dosey', 'own_first', 'silent');
create type public.medicine_form as enum (
  'tablet', 'capsule', 'syrup', 'injection', 'inhaler', 'drops', 'cream', 'other'
);
create type public.dose_status as enum ('taken', 'skipped', 'missed');

-- ---------------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  duck_name text not null default 'Dosey' check (char_length(duck_name) between 1 and 40),
  tone public.dosey_tone not null default 'cheerful',
  language text not null default 'en' check (language in ('en', 'ur', 'hi', 'ar', 'es')),
  voice_mode public.voice_mode not null default 'dosey',
  snooze_minutes smallint not null default 10 check (snooze_minutes between 1 and 120),
  trial_started_at timestamptz not null default now(),
  purchased_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile automatically when someone signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', null));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Medicines
-- ---------------------------------------------------------------------------
create table public.medicines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  strength text check (char_length(strength) <= 60),
  form public.medicine_form not null default 'tablet',
  dose_amount text not null default '1' check (char_length(dose_amount) <= 30),
  instructions text[] not null default '{}',
  notes text check (char_length(notes) <= 500),
  pill_count integer check (pill_count >= 0),
  refill_threshold integer not null default 7 check (refill_threshold >= 0),
  color text not null default '#F6C445',
  start_date date not null default current_date,
  end_date date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint medicines_dates check (end_date is null or end_date >= start_date)
);

create index medicines_user_id_idx on public.medicines (user_id);

create trigger medicines_set_updated_at
  before update on public.medicines
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Schedules: one row per reminder time of a medicine
-- weekdays uses 1 = Sunday ... 7 = Saturday (same as expo-notifications).
-- An empty array means every day.
-- ---------------------------------------------------------------------------
create table public.schedules (
  id uuid primary key default gen_random_uuid(),
  medicine_id uuid not null references public.medicines (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  time_of_day time not null,
  weekdays smallint[] not null default '{}'
    check (weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  created_at timestamptz not null default now()
);

create index schedules_medicine_id_idx on public.schedules (medicine_id);
create index schedules_user_id_idx on public.schedules (user_id);

-- ---------------------------------------------------------------------------
-- Dose logs: what happened to each scheduled dose
-- ---------------------------------------------------------------------------
create table public.dose_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  medicine_id uuid not null references public.medicines (id) on delete cascade,
  schedule_id uuid references public.schedules (id) on delete set null,
  scheduled_for timestamptz not null,
  status public.dose_status not null,
  skip_reason text check (char_length(skip_reason) <= 200),
  logged_at timestamptz not null default now(),
  constraint dose_logs_one_per_dose unique (medicine_id, scheduled_for)
);

create index dose_logs_user_scheduled_idx on public.dose_logs (user_id, scheduled_for desc);
create index dose_logs_schedule_id_idx on public.dose_logs (schedule_id);

-- ---------------------------------------------------------------------------
-- Row Level Security: every row belongs to exactly one user
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.medicines enable row level security;
alter table public.schedules enable row level security;
alter table public.dose_logs enable row level security;

-- profiles
create policy "Users read own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "Users update own profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- The purchase and trial columns are written only by the server (store receipt
-- validation will run in an Edge Function), never by the app.
revoke update (purchased_at, trial_started_at) on public.profiles from authenticated, anon;

-- medicines
create policy "Users read own medicines" on public.medicines
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users add own medicines" on public.medicines
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users update own medicines" on public.medicines
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users delete own medicines" on public.medicines
  for delete to authenticated using ((select auth.uid()) = user_id);

-- schedules (must point at a medicine the user owns)
create policy "Users read own schedules" on public.schedules
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users add own schedules" on public.schedules
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.medicines m
      where m.id = medicine_id and m.user_id = (select auth.uid())
    )
  );
create policy "Users update own schedules" on public.schedules
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.medicines m
      where m.id = medicine_id and m.user_id = (select auth.uid())
    )
  );
create policy "Users delete own schedules" on public.schedules
  for delete to authenticated using ((select auth.uid()) = user_id);

-- dose logs (must point at a medicine the user owns)
create policy "Users read own dose logs" on public.dose_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users add own dose logs" on public.dose_logs
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.medicines m
      where m.id = medicine_id and m.user_id = (select auth.uid())
    )
  );
create policy "Users update own dose logs" on public.dose_logs
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users delete own dose logs" on public.dose_logs
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Taking a dose: log it and count down the pill supply in one step
-- ---------------------------------------------------------------------------
create or replace function public.log_dose(
  p_medicine_id uuid,
  p_schedule_id uuid,
  p_scheduled_for timestamptz,
  p_status public.dose_status,
  p_skip_reason text default null
)
returns public.dose_logs
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_previous public.dose_status;
  v_log public.dose_logs;
begin
  select status into v_previous
  from public.dose_logs
  where medicine_id = p_medicine_id and scheduled_for = p_scheduled_for;

  insert into public.dose_logs (medicine_id, schedule_id, scheduled_for, status, skip_reason)
  values (p_medicine_id, p_schedule_id, p_scheduled_for, p_status, p_skip_reason)
  on conflict (medicine_id, scheduled_for) do update
    set status = excluded.status,
        skip_reason = excluded.skip_reason,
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

revoke execute on function public.log_dose(uuid, uuid, timestamptz, public.dose_status, text) from public, anon;
grant execute on function public.log_dose(uuid, uuid, timestamptz, public.dose_status, text) to authenticated;
