/**
 * DoseDuck's privacy policy, in one place.
 *
 * The in-app screen (src/app/(app)/privacy.tsx) renders this, and
 * scripts/site/build-site.mjs turns it into the privacy page of the DoseDuck website
 * (site/privacy/) that the Play Store listing links to. After editing, run:
 *   node --experimental-strip-types --import ./tests/register.mjs scripts/site/build-site.mjs
 * A unit test fails if the website and this file disagree.
 *
 * Keep every statement true to the code: what is stored where (supabase/migrations),
 * what stays on the phone (src/lib/voice.ts, src/lib/offline-cache.ts) and who it goes to.
 * No React Native imports here, so Node can load it.
 */

import { COMPANY_NAME, SITE_PAGES, SUPPORT_EMAIL } from '@/lib/site';

/** Who runs DoseDuck and how to reach them. */
export const DEVELOPER_NAME = COMPANY_NAME;
export const CONTACT_EMAIL = SUPPORT_EMAIL;

/** Where the web copy is served (the DoseDuck website). */
export const PRIVACY_POLICY_URL = SITE_PAGES.privacy;

export const POLICY_UPDATED = '24 December 2026';

/** A paragraph, or a bulleted list. */
export type PolicyBlock = string | string[];

export type PolicySection = {
  /** Stable anchor on the web page, e.g. #delete-your-data. */
  id: string;
  heading: string;
  blocks: PolicyBlock[];
};

export const POLICY_INTRO =
  `DoseDuck is a medicine reminder app made by ${DEVELOPER_NAME} ("we", "us"). ` +
  'This policy explains what information the app collects, where it is kept, who can see it and how you can delete it.';

export const POLICY_SECTIONS: PolicySection[] = [
  {
    id: 'short-version',
    heading: 'The short version',
    blocks: [
      [
        'We collect only what DoseDuck needs to remind you and keep a record of your doses.',
        'We do not sell your information, show ads, or use analytics or advertising trackers.',
        'Your medicine information is shared only with family members you choose to link with.',
        'Voice reminders you record stay on your phone and are never uploaded.',
        'You can delete your account and everything stored with it at any time from Settings.',
      ],
    ],
  },
  {
    id: 'what-we-collect',
    heading: 'What we collect and keep on our servers',
    blocks: [
      'When you use DoseDuck with an account, we store the following:',
      [
        'Account: your email address and password, and the name you choose to give. Passwords are stored by our sign-in provider in scrambled (hashed) form, so we never see them. We also record when your account and free trial started.',
        'Medicines and doses: the medicines you add (name, strength, form, dose, instructions, notes, pill count, refill level, colour, start and end dates), their reminder times and days, and whether each dose was taken or skipped, with the time and any skip reason you give.',
        "Settings: Dosey's name, tone, language and voice choice, your snooze length, how long to wait before alerting family, and your phone's time zone so alerts show the right local time.",
        "Family flock: invite codes, who you are linked with, the sharing level you picked, nicknames, whether alerts are on, and missed-dose alerts (the medicine's name and strength, the dose time, and whether it was taken later). We also note failed invite-code attempts for a short while to stop people guessing codes.",
        "Device details: if you turn on family alerts, a push notification token for your phone and whether it is Android or iOS. So the lock-screen alarm can save your answer when the app is closed, the phone also gets a random device key, which we keep only in scrambled form.",
        'Purchases: if you buy the lifetime unlock, the Google Play purchase token, order number, product, purchase time and whether it was a test purchase. Google takes the payment, so we never see your card or payment details.',
      ],
    ],
  },
  {
    id: 'on-your-phone',
    heading: 'What stays on your phone only',
    blocks: [
      [
        'Voice recordings: the microphone is used only while you record your own reminder for a medicine. The recording is saved in the app on your phone and is never sent to us or anyone else. It is removed when you delete the recording or the medicine, delete your account in the app, or uninstall DoseDuck.',
        'An offline copy of your medicines and recent history, so reminders and the Today screen work without internet. It is removed when you sign out. Answers you give while offline wait on the phone until they can be sent.',
        'Your reminder alarms and app preferences, such as the light or dark theme.',
      ],
      "Dosey's spoken reminders use your phone's own text-to-speech service, which comes from your phone's maker or Google and follows their privacy terms.",
    ],
  },
  {
    id: 'how-we-use-it',
    heading: 'How we use your information',
    blocks: [
      [
        'To show and sound your medicine reminders, and to record doses, pill counts, streaks and history.',
        'To send family alerts to the people you link with.',
        'To check your free trial and verify and restore your purchase.',
        'To send account emails you ask for, such as confirming your email address or resetting your password.',
        'To keep the service working and secure.',
      ],
      'We do not use your information for advertising, profiling or selling, and DoseDuck contains no analytics or advertising software.',
    ],
  },
  {
    id: 'health-information',
    heading: 'Health information',
    blocks: [
      'The medicines you take and your dose history are health information. We treat them as sensitive: they are used only to run the features you use, are never sold or used for advertising, and are shared only with the family members you choose and with the service providers below that store and deliver them for us.',
      'DoseDuck reminds and records. It does not give medical advice. Ask your doctor or pharmacist before changing any dose.',
    ],
  },
  {
    id: 'who-can-see-it',
    heading: 'Who can see your information',
    blocks: [
      'Family flock. Nothing is shared until you create an invite and someone joins with your code. Then:',
      [
        'You and the people you link with can see each other\'s name.',
        'Everyone you add as a caregiver can get an alert when a dose is missed, showing the medicine\'s name and strength and the dose time, and a note if it is taken later.',
        'If you choose full sharing, they can also see your medicines, reminder times and dose history.',
        'You can change the sharing level or remove someone at any time, and either person can end a link.',
      ],
      'Service providers that run parts of DoseDuck for us, only to provide the app:',
      [
        'Supabase stores your account and app data, handles sign-in and sends account emails. Our database is hosted in the Tokyo (Japan) region.',
        "Expo delivers app updates and sends family alert notifications through the Expo push service.",
        'Google delivers notifications to Android phones through Firebase Cloud Messaging, handles purchases through Google Play, and confirms purchases to us through the Google Play Developer API.',
      ],
      'We may also share information if the law requires it. We never sell it.',
    ],
  },
  {
    id: 'phone-permissions',
    heading: 'Phone permissions',
    blocks: [
      [
        'Notifications and exact alarms: to remind you at the right minute, including on the lock screen.',
        'Start after restart: to set your reminders again when the phone restarts.',
        'Microphone: only when you choose to record your own voice reminder.',
        'Vibration: for reminder alerts.',
      ],
      "You can turn any of these off in your phone's settings, though some reminders may then not work.",
    ],
  },
  {
    id: 'security',
    heading: 'How we protect it',
    blocks: [
      'Information travels between the app and our servers over encrypted connections (HTTPS). Database rules let each account read only its own information and what other people have chosen to share with it. No system is perfectly secure, but we work to keep your information safe.',
      'Your information is stored in Japan, and our providers may process it in other countries to deliver their services.',
    ],
  },
  {
    id: 'delete-your-data',
    heading: 'Keeping and deleting your information',
    blocks: [
      'We keep your information while you have an account. You can delete it at any time:',
      [
        'In the app: open Settings, then Account, then Delete account. This removes your account, medicines, dose history, family links, alerts, push tokens, device keys and purchase records from our servers straight away, and deletes your voice recordings on that phone.',
        `Without the app: email ${CONTACT_EMAIL} from the email address on your account and ask us to delete it. We will delete it and tell you when it is done. The steps are also at ${SITE_PAGES.deleteData}.`,
      ],
      "Signing out removes your phone's push token, device key and offline copy. Copies may remain in our provider's routine backups for a short time before they are overwritten. Google Play keeps its own record of your purchase under Google's privacy policy, which is how you can restore the purchase later.",
    ],
  },
  {
    id: 'your-choices',
    heading: 'Your choices and rights',
    blocks: [
      `You can see and change your information in the app at any time. You can also email us to ask for a copy of it, to correct it or to delete it. Depending on where you live, you may have more rights over your information, such as objecting to how it is used, and you can complain to your local data protection authority.`,
    ],
  },
  {
    id: 'children',
    heading: 'Children',
    blocks: [
      'DoseDuck is not directed at children under 13, and we do not knowingly collect information from children under 13 (or the minimum age in your country). If you think a child has created an account, email us and we will delete it. If a parent or carer uses DoseDuck to remind them about a child\'s medicine, the account and its information belong to that adult.',
    ],
  },
  {
    id: 'changes',
    heading: 'Changes to this policy',
    blocks: [
      'If we change this policy, we will update this page and the date at the top, and the app will show the new version.',
    ],
  },
  {
    id: 'contact',
    heading: 'Contact us',
    blocks: [`Questions about privacy or your information: ${CONTACT_EMAIL}.`],
  },
];
