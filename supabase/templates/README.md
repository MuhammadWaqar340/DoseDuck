# DoseDuck auth email templates

Branded Supabase Auth emails, sent from `support@wackispace.com`.

- `build.py` writes the HTML files and `subjects.json`. Edit the copy there, then run `python3 supabase/templates/build.py`.
- Paste each file into Supabase > Authentication > Emails > Templates, with the subject from `subjects.json`:
  - Confirm sign up: `confirm-signup.html`
  - Reset password: `reset-password.html`
  - Magic link: `magic-link.html`
  - Change email address: `change-email.html`
  - Invite user: `invite.html`
  - Reauthentication: `reauthentication.html`
- Free-tier projects created after 3 June 2026 can only edit templates once custom SMTP is on.
- Confirm sign up and Reset password show the code (`{{ .Token }}`, typed into `src/app/verify-code.tsx`) and a button with `{{ .ConfirmationURL }}` for the phone, which opens `src/app/auth-callback.tsx` (PKCE). Opening the link uses up the code too.
- The header image is `site/assets/apple-touch-icon.png` on doseduck.wackispace.com, so don't remove that file from the site.
