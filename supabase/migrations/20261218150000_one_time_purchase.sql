-- DoseDuck milestone 4: a 14-day free trial, then one Google Play payment unlocks
-- DoseDuck for life. No subscription.
--
-- The phone buys through Google Play, then sends the purchase token to the
-- `verify-purchase` Edge Function. The function asks Google whether the token is a
-- real, paid purchase of this app's product and only then calls `record_purchase`
-- (service role only), which sets `profiles.purchased_at`. The app never writes it.
--
-- After the trial, without a purchase, medicine reminders keep working as ordinary
-- notifications. Only the extras pause: the full-screen alarm, Dosey's voice and
-- family alerts. The family-alert part is enforced here as well as in the app.

-- ---------------------------------------------------------------------------
-- Who has full access
-- ---------------------------------------------------------------------------
create or replace function private.has_full_access(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = p_user
      and (purchased_at is not null or trial_started_at > now() - interval '14 days')
  );
$$;

-- ---------------------------------------------------------------------------
-- Verified Google Play purchases
-- ---------------------------------------------------------------------------
create table private.purchases (
  purchase_token text primary key check (char_length(purchase_token) <= 1000),
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id text not null check (char_length(product_id) <= 100),
  order_id text check (char_length(order_id) <= 100),
  purchased_at timestamptz not null,
  -- A Play Console licence tester's purchase (no money changed hands).
  is_test boolean not null default false,
  verified_at timestamptz not null default now()
);
create index purchases_user_idx on private.purchases (user_id);

-- Called only by the verify-purchase Edge Function after Google confirmed the token.
-- A purchase belongs to one DoseDuck account at a time: restoring it on another
-- account moves it there (for a new sign-in on a new phone).
create or replace function public.record_purchase(
  p_user uuid,
  p_token text,
  p_product text,
  p_order text,
  p_purchased_at timestamptz,
  p_is_test boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous uuid;
begin
  select user_id into v_previous from private.purchases where purchase_token = p_token;

  insert into private.purchases (purchase_token, user_id, product_id, order_id, purchased_at, is_test)
  values (p_token, p_user, p_product, p_order, p_purchased_at, coalesce(p_is_test, false))
  on conflict (purchase_token) do update
    set user_id = excluded.user_id, verified_at = now();

  update public.profiles
  set purchased_at = coalesce(purchased_at, p_purchased_at)
  where id = p_user;

  if v_previous is not null and v_previous <> p_user then
    update public.profiles
    set purchased_at = (select min(purchased_at) from private.purchases where user_id = v_previous)
    where id = v_previous;
  end if;
end;
$$;

revoke execute on function public.record_purchase(uuid, text, text, text, timestamptz, boolean)
  from public, anon, authenticated;
grant execute on function public.record_purchase(uuid, text, text, text, timestamptz, boolean)
  to service_role;
revoke execute on function private.has_full_access(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Family alerts need full access (trial or purchase) on the patient's side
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

  -- Trial over and not bought: family alerts are paused.
  if not private.has_full_access(p_user) then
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

revoke execute on function private.report_missed_for(uuid, uuid, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- One SELECT policy per table instead of two (own rows + full-share caregivers),
-- so Postgres checks a single policy per row.
-- ---------------------------------------------------------------------------
drop policy "Users read own medicines" on public.medicines;
drop policy "Caregivers read shared medicines" on public.medicines;
create policy "Owners and caregivers read medicines" on public.medicines
  for select to authenticated
  using ((select auth.uid()) = user_id or private.is_full_caregiver_of(user_id));

drop policy "Users read own schedules" on public.schedules;
drop policy "Caregivers read shared schedules" on public.schedules;
create policy "Owners and caregivers read schedules" on public.schedules
  for select to authenticated
  using ((select auth.uid()) = user_id or private.is_full_caregiver_of(user_id));

drop policy "Users read own dose logs" on public.dose_logs;
drop policy "Caregivers read shared dose logs" on public.dose_logs;
create policy "Owners and caregivers read dose logs" on public.dose_logs
  for select to authenticated
  using ((select auth.uid()) = user_id or private.is_full_caregiver_of(user_id));
