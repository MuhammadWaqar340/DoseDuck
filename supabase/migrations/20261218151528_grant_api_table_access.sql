-- Fix "permission denied for table medicines": this project's default privileges gave
-- anon and authenticated no SELECT / INSERT / UPDATE / DELETE on new public tables, so
-- nothing was readable through the API. Row Level Security still decides which rows each
-- user sees; these grants only let the API reach the tables at all.
-- Applied to the live project as version 20261218151528.

revoke truncate, trigger, references on public.profiles, public.medicines, public.schedules, public.dose_logs, public.flock_links, public.push_tokens, public.missed_dose_alerts from anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.medicines to authenticated;
grant select, insert, update, delete on public.schedules to authenticated;
grant select, insert, update, delete on public.dose_logs to authenticated;
grant select, delete on public.flock_links to authenticated;
grant select on public.push_tokens to authenticated;
grant select on public.missed_dose_alerts to authenticated;
