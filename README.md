# DoseDuck 🦆

A medication reminder app with a duck named **Dosey** who looks after your medicines,
reminds you out loud when a dose is due, and cheers when you take it.

Built with **Expo (React Native, SDK 58)**, **Expo Router** and **Supabase**.
Android first; iOS uses the same code.

## What works in this first milestone

- Email sign-up, sign-in and password reset (Supabase Auth, email confirmation links open the app).
- Add, edit, pause and delete medicines: name, strength, dose, form, instructions, pill count, colour.
- Several reminder times per medicine, every day or chosen weekdays.
- Reminders scheduled on the phone (work offline, with the app closed). On Android they use
  exact alarm-clock delivery and a high-priority channel.
- Notification buttons: **Taken**, **Snooze**, **Skip**.
- Full-screen reminder with Dosey, spoken aloud in English, Urdu, Hindi, Arabic or Spanish
  (text-to-speech), or **your own recorded voice** for each medicine.
- Today screen with Dosey's mood, due / late / missed / taken doses, one-tap Taken, refill warnings.
- Settings: duck name, language, tone (Cheerful, Calm, Strict coach), voice mode, snooze length,
  test reminder, trial status.

Milestone 2 adds the **full-screen Dosey alarm** (Android): at dose time Dosey turns on the screen,
appears over the lock screen and speaks, even with the app closed (local native module in
`modules/dosey-alarm`). Taken / Snooze / Skip work on the lock screen.

Coming next: iOS AlarmKit alarm, caregiver "flock",
history and streaks, in-app one-time purchase, offline cache.

## Run it

```bash
cp .env.example .env
npm install
npx expo run:android      # builds a development build on a connected phone or emulator
```

Expo Go is not enough: notifications with exact alarms, voice recording and the date picker need a
development build. Build one in the cloud with `npx eas-cli@latest build --profile development --platform android`.

## Supabase

The schema lives in `supabase/migrations`. It creates `profiles`, `medicines`, `schedules` and
`dose_logs`, all with Row Level Security so each user only sees their own data, plus a `log_dose`
function that records a dose and counts down the pill supply.

Auth settings to set in the Supabase dashboard (Authentication > URL Configuration):

- Add `doseduck://**` to **Redirect URLs** (and `exp+doseduck://**` for development builds).

## Builds

| How | When |
| --- | --- |
| `npx eas-cli@latest build -p android --profile preview` | Normal path, uses the free EAS quota |
| GitHub Actions > **Android build (GitHub fallback)** > Run workflow | When the EAS quota is used up. Runs `eas build --local` on a GitHub runner and uploads the APK/AAB as an artifact |

### Over-the-air updates (no new APK)

Builds include `expo-updates` and listen on a channel named after their profile (`preview`, `production`).
JavaScript-only changes reach installed phones as an update, downloaded the next time the app opens:

```bash
npx eas-cli@latest update --channel preview --message "What changed"
# or run the EAS workflow .eas/workflows/preview-update.yml from expo.dev
```

`runtimeVersion` uses the `fingerprint` policy, so an update only goes to builds with the same native
code. Native changes (anything in `modules/`, new native packages, `app.json` plugins or permissions)
still need a new build.

The fallback needs an `EXPO_TOKEN` repository secret. Run `npx eas-cli@latest init` once to link the
project to your Expo account before the first build.

## Checks

```bash
npm run typecheck
npm run lint
```
