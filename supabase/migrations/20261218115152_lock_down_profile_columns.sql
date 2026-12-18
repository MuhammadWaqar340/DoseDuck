-- A table-level UPDATE grant overrides column revokes, so grant only the editable columns.
-- purchased_at and trial_started_at stay server-only (store receipt checks will set them).
revoke update on public.profiles from authenticated, anon;
grant update (display_name, duck_name, tone, language, voice_mode, snooze_minutes)
  on public.profiles to authenticated;

-- Trigger-only function: not callable through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
