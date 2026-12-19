-- 1. Pill counts follow the dose: "2" tablets or capsules count down by 2, not 1.
--    Other forms (syrup, drops, cream, ...) and doses that aren't a whole number keep
--    counting one per dose, as before. The app mirrors this in doseUnits() (schedule.ts).
-- 2. Delete account: people can remove their DoseDuck account and everything in it from
--    Settings (Google Play requires in-app account deletion). Every table references
--    auth.users with ON DELETE CASCADE, so removing the user removes their data.
-- Both are function changes only; no rows are changed by this migration.

create or replace function private.dose_units(p_form public.medicine_form, p_amount text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when p_form in ('tablet', 'capsule') and btrim(coalesce(p_amount, '')) ~ '^[0-9]{1,2}$'
      then greatest(1, least(20, btrim(p_amount)::integer))
    else 1
  end;
$$;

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
  v_units integer;
begin
  if p_user is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  select private.dose_units(form, dose_amount) into v_units
  from public.medicines where id = p_medicine_id and user_id = p_user;
  if not found then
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

  -- Count down only the first time a dose becomes "taken".
  if p_status = 'taken' and v_previous is distinct from 'taken' then
    update public.medicines
    set pill_count = greatest(pill_count - v_units, 0)
    where id = p_medicine_id and pill_count is not null;
  elsif v_previous = 'taken' and p_status <> 'taken' then
    update public.medicines
    set pill_count = pill_count + v_units
    where id = p_medicine_id and pill_count is not null;
  end if;

  return v_log;
end;
$$;

create or replace function public.delete_my_account()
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
  delete from auth.users where id = v_user;
end;
$$;

revoke execute on function private.dose_units(public.medicine_form, text) from public, anon, authenticated;
revoke execute on function private.log_dose_for(uuid, uuid, uuid, timestamptz, public.dose_status, text) from public, anon, authenticated;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
