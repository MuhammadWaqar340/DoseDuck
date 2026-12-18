-- Performance: one SELECT policy per table instead of two (own rows + full-share
-- caregivers), as the Supabase performance advisor suggests. Same access as before.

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
