import type { IconName } from '@/components/ui/icon';
import type { DoseyTone, DuckLanguage, Medicine, MedicineForm, VoiceMode } from '@/lib/database.types';

/**
 * Dosey's words. Medicine names stay exactly as the user typed them; only the
 * sentence around them is translated. Tones are English-only for now: other
 * languages use one neutral sentence until native speakers review them.
 */

export const LANGUAGES: { value: DuckLanguage; label: string; speech: string; rtl: boolean }[] = [
  { value: 'en', label: 'English', speech: 'en-US', rtl: false },
  { value: 'ur', label: 'اردو (Urdu)', speech: 'ur-PK', rtl: true },
  { value: 'hi', label: 'हिन्दी (Hindi)', speech: 'hi-IN', rtl: false },
  { value: 'ar', label: 'العربية (Arabic)', speech: 'ar-SA', rtl: true },
  { value: 'es', label: 'Español (Spanish)', speech: 'es-ES', rtl: false },
];

export const TONES: { value: DoseyTone; label: string; description: string }[] = [
  { value: 'cheerful', label: 'Cheerful', description: 'Warm, playful and encouraging' },
  { value: 'calm', label: 'Calm', description: 'Short and quiet, easy to follow' },
  { value: 'strict', label: 'Strict coach', description: 'Firm, for when soft nudges get ignored' },
];

export const TONE_ICONS: Record<DoseyTone, IconName> = { cheerful: 'tone', calm: 'bedtime', strict: 'verified' };

export const VOICE_MODES: { value: VoiceMode; label: string; description: string; icon: IconName }[] = [
  { value: 'dosey', label: 'Dosey speaks', description: 'Dosey reads each reminder aloud', icon: 'voice' },
  { value: 'own_first', label: 'My recordings first', description: 'Plays your recording when a medicine has one', icon: 'mic' },
  { value: 'silent', label: 'Quiet', description: 'Silent notifications, no voice', icon: 'bell' },
];

export const FORMS: { value: MedicineForm; label: string; icon: IconName }[] = [
  { value: 'tablet', label: 'Tablet', icon: 'tablet' },
  { value: 'capsule', label: 'Capsule', icon: 'capsule' },
  { value: 'syrup', label: 'Syrup', icon: 'syrup' },
  { value: 'injection', label: 'Injection', icon: 'injection' },
  { value: 'inhaler', label: 'Inhaler', icon: 'inhaler' },
  { value: 'drops', label: 'Drops', icon: 'drops' },
  { value: 'cream', label: 'Cream', icon: 'cream' },
  { value: 'other', label: 'Other', icon: 'otherForm' },
];

export type InstructionKey =
  | 'before_food'
  | 'after_food'
  | 'with_food'
  | 'with_water'
  | 'avoid_dairy'
  | 'at_bedtime';

const INSTRUCTIONS: Record<InstructionKey, Record<DuckLanguage, string>> = {
  before_food: {
    en: 'before food',
    ur: 'کھانے سے پہلے',
    hi: 'खाने से पहले',
    ar: 'قبل الأكل',
    es: 'antes de comer',
  },
  after_food: {
    en: 'after food',
    ur: 'کھانے کے بعد',
    hi: 'खाने के बाद',
    ar: 'بعد الأكل',
    es: 'después de comer',
  },
  with_food: {
    en: 'with food',
    ur: 'کھانے کے ساتھ',
    hi: 'खाने के साथ',
    ar: 'مع الطعام',
    es: 'con comida',
  },
  with_water: {
    en: 'with a full glass of water',
    ur: 'پانی کے پورے گلاس کے ساتھ',
    hi: 'एक गिलास पानी के साथ',
    ar: 'مع كوب كامل من الماء',
    es: 'con un vaso de agua',
  },
  avoid_dairy: {
    en: 'and avoid dairy',
    ur: 'اور دودھ سے پرہیز کریں',
    hi: 'और दूध से बचें',
    ar: 'وتجنب منتجات الألبان',
    es: 'y evita los lácteos',
  },
  at_bedtime: {
    en: 'at bedtime',
    ur: 'سونے سے پہلے',
    hi: 'सोने से पहले',
    ar: 'قبل النوم',
    es: 'antes de dormir',
  },
};

export const INSTRUCTION_OPTIONS: { value: InstructionKey; label: string }[] = (
  Object.keys(INSTRUCTIONS) as InstructionKey[]
).map((value) => ({ value, label: INSTRUCTIONS[value].en.replace(/^and /, '') }));

export function medicineLabel(medicine: Pick<Medicine, 'name' | 'strength'>): string {
  return medicine.strength ? `${medicine.name} ${medicine.strength}` : medicine.name;
}

/** "1 tablet · with food", the line under a medicine's name. */
export function doseDetail(medicine: Pick<Medicine, 'dose_amount' | 'form' | 'instructions'>): string {
  const form = FORMS.find((f) => f.value === medicine.form);
  const amount = `${medicine.dose_amount} ${form && form.value !== 'other' ? form.label.toLowerCase() : ''}`.trim();
  const how = instructionText(medicine, 'en');
  return how ? `${amount} · ${how}` : amount;
}

function instructionText(medicine: Pick<Medicine, 'instructions'>, lang: DuckLanguage): string {
  return medicine.instructions
    .filter((key): key is InstructionKey => key in INSTRUCTIONS)
    .map((key) => INSTRUCTIONS[key][lang])
    .join(lang === 'en' || lang === 'es' ? ', ' : '، ');
}

type ReminderInput = {
  medicine: Pick<Medicine, 'name' | 'strength' | 'dose_amount' | 'instructions'>;
  time: string;
  tone: DoseyTone;
  language: DuckLanguage;
  duckName: string;
};

/** The main sentence Dosey says and shows when a dose is due. */
export function reminderMessage({ medicine, time, tone, language }: ReminderInput): string {
  const med = medicineLabel(medicine);
  const how = instructionText(medicine, language);
  const howEn = how ? ` ${how}` : '';
  // "your" is left out when the name already starts with it ("your medicine"), so it never reads "your your".
  const yourMed = /^your\s/i.test(med) ? med : `your ${med}`;

  switch (language) {
    case 'ur':
      return `قیں قیں! ${time} ہو گئے ہیں، اپنی ${med} لینے کا وقت ہے${how ? ` (${how})` : ''}۔`;
    case 'hi':
      return `क्वैक! ${time} बज गए हैं, आपकी ${med} लेने का समय है${how ? ` (${how})` : ''}।`;
    case 'ar':
      return `كواك! الساعة ${time}، حان وقت دوائك ${med}${how ? ` (${how})` : ''}.`;
    case 'es':
      return `¡Cuac! Son las ${time}, es hora de tu ${med}${how ? ` (${how})` : ''}.`;
    default:
      switch (tone) {
        case 'calm':
          return `It's ${time}. Time for ${med}${howEn}.`;
        case 'strict':
          return `${time}. Take ${yourMed} now${howEn}. No excuses!`;
        default:
          return `Quack! It's ${time}, time for ${yourMed}${howEn}.`;
      }
  }
}

/** Short title for the notification. */
export function reminderTitle(duckName: string, language: DuckLanguage): string {
  switch (language) {
    case 'ur':
      return `${duckName} یاد دلا رہا ہے`;
    case 'hi':
      return `${duckName} याद दिला रहा है`;
    case 'ar':
      return `${duckName} يذكّرك`;
    case 'es':
      return `${duckName} te recuerda`;
    default:
      return `${duckName} says it's time`;
  }
}

export type DuckMood = 'happy' | 'reminding' | 'worried' | 'sleepy' | 'proud' | 'concerned';

export function moodLine(mood: DuckMood, tone: DoseyTone, duckName: string): string {
  const lines: Record<DuckMood, Record<DoseyTone, string>> = {
    happy: {
      cheerful: 'All done for now. Splash time!',
      calm: 'You are all caught up.',
      strict: 'Good. Keep it that way.',
    },
    reminding: {
      cheerful: 'A dose is ready for you. Waddle over!',
      calm: 'A dose is due.',
      strict: 'A dose is due. Take it now.',
    },
    worried: {
      cheerful: 'Quack quack... did you forget one?',
      calm: 'One dose is running late.',
      strict: 'You are late. Take it now.',
    },
    sleepy: {
      cheerful: `${duckName} is napping. Nothing due right now.`,
      calm: 'Nothing due right now.',
      strict: 'Nothing due. Stay ready.',
    },
    proud: {
      cheerful: "Every dose on time today. I'm so proud I could fly!",
      calm: 'Every dose taken today. Well done.',
      strict: 'Perfect day. Do it again tomorrow.',
    },
    concerned: {
      cheerful: 'Some pills are running low. Time for a refill?',
      calm: 'Some medicines are running low.',
      strict: 'Refill your medicines before you run out.',
    },
  };
  return lines[mood][tone];
}
