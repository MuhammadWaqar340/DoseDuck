import type { IconName } from '@/components/ui/icon';
import type { DoseyTone, DuckLanguage, Medicine, MedicineForm, VoiceMode } from '@/lib/database.types';

/**
 * Dosey's words. Medicine names stay exactly as the user typed them; only the
 * sentence around them is translated. Every language has the three tones.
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

/** Due: the dose time has come. Late: the dose is still waiting (a snooze, or minutes after the time). */
export type ReminderStage = 'due' | 'late';

type ReminderInput = {
  medicine: Pick<Medicine, 'name' | 'strength' | 'dose_amount' | 'instructions'> & { form?: MedicineForm };
  time: string;
  tone: DoseyTone;
  language: DuckLanguage;
  duckName: string;
  /** What Dosey calls the user (profile.display_name). Without one Dosey says "Hi there". */
  userName?: string | null;
  stage?: ReminderStage;
  /** Picks which wording is used, so a reminder doesn't sound the same every day. Same seed, same line. */
  seed?: number;
};

type DoseWords = { one: string; two?: string; few: string; many?: string };

/** How a dose is counted out loud ("1 tablet", "2 gotas"). Syrup, cream and other use the amount as typed. */
const DOSE_WORDS: Partial<Record<MedicineForm, Record<DuckLanguage, DoseWords>>> = {
  tablet: {
    en: { one: 'tablet', few: 'tablets' },
    ur: { one: 'گولی', few: 'گولیاں' },
    hi: { one: 'गोली', few: 'गोलियाँ' },
    ar: { one: 'قرص واحد', two: 'قرصان', few: 'أقراص', many: 'قرصًا' },
    es: { one: 'pastilla', few: 'pastillas' },
  },
  capsule: {
    en: { one: 'capsule', few: 'capsules' },
    ur: { one: 'کیپسول', few: 'کیپسول' },
    hi: { one: 'कैप्सूल', few: 'कैप्सूल' },
    ar: { one: 'كبسولة واحدة', two: 'كبسولتان', few: 'كبسولات', many: 'كبسولة' },
    es: { one: 'cápsula', few: 'cápsulas' },
  },
  injection: {
    en: { one: 'injection', few: 'injections' },
    ur: { one: 'انجکشن', few: 'انجکشن' },
    hi: { one: 'इंजेक्शन', few: 'इंजेक्शन' },
    ar: { one: 'حقنة واحدة', two: 'حقنتان', few: 'حقن', many: 'حقنة' },
    es: { one: 'inyección', few: 'inyecciones' },
  },
  inhaler: {
    en: { one: 'puff', few: 'puffs' },
    ur: { one: 'پف', few: 'پف' },
    hi: { one: 'पफ़', few: 'पफ़' },
    ar: { one: 'بخة واحدة', two: 'بختان', few: 'بخات', many: 'بخة' },
    es: { one: 'inhalación', few: 'inhalaciones' },
  },
  drops: {
    en: { one: 'drop', few: 'drops' },
    ur: { one: 'قطرہ', few: 'قطرے' },
    hi: { one: 'बूंद', few: 'बूंदें' },
    ar: { one: 'قطرة واحدة', two: 'قطرتان', few: 'قطرات', many: 'قطرة' },
    es: { one: 'gota', few: 'gotas' },
  },
};

/** "1 tablet", "2 قرصان", or the amount as typed ("5 ml"). Empty when there is nothing useful to say. */
function doseWords(medicine: Pick<Medicine, 'dose_amount'> & { form?: MedicineForm }, lang: DuckLanguage): string {
  const amount = (medicine.dose_amount ?? '').trim();
  if (!amount) return '';
  const words = medicine.form ? DOSE_WORDS[medicine.form]?.[lang] : undefined;
  const n = Number(amount.replace(',', '.'));
  if (!/^\d+([.,]\d+)?$/.test(amount) || !Number.isFinite(n)) return amount; // "5 ml", "½"
  if (!words) return '';
  if (lang === 'ar') {
    if (n === 1) return words.one;
    if (n === 2) return words.two ?? `${amount} ${words.few}`;
    if (Number.isInteger(n) && n >= 3 && n <= 10) return `${amount} ${words.few}`;
    return `${amount} ${words.many ?? words.few}`;
  }
  return `${amount} ${n <= 1 ? words.one : words.few}`;
}

/** Uppercase the first letter, after any opening ¡ or ¿. */
function cap(s: string): string {
  return s.replace(/^([¡¿]?)(\p{Ll})/u, (_, p: string, c: string) => p + c.toUpperCase());
}

function hashSeed(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function pick(lines: string[], seed: number): string {
  return lines[seed % lines.length];
}

/** Spanish says "Es la 1:00" but "Son las 9:00". */
function esClock(time: string): string {
  return /^(1|13)[:.h]/.test(time.trim()) ? `Es la ${time}` : `Son las ${time}`;
}

type Words = {
  /** The user's name, or null. */
  n: string | null;
  duck: string;
  time: string;
  med: string;
  dose: string;
  how: string;
};

type Lines = Record<DoseyTone, Record<ReminderStage | 'taken', (w: Words) => string[]>>;

const EN: Lines = (() => {
  const hi = (n: string | null) => (n ? `Hi ${n}` : 'Hi there');
  const yourMed = (med: string) => (/^your\s/i.test(med) ? med : `your ${med}`);
  const what = ({ med, dose, how }: Words) => `${yourMed(med)}${dose ? `, ${dose}` : ''}${how ? `, ${how}` : ''}`;
  const lead = (n: string | null, rest: string) => cap(n ? `${n}, ${rest}` : rest);
  const thanks = (n: string | null) => (n ? `, ${n}` : '');
  return {
    cheerful: {
      due: (w) => [
        `${hi(w.n)}, I'm ${w.duck}! I'm feeling so sick. It's ${w.time}, time for ${what(w)}. Take it and we'll both feel better!`,
        `${hi(w.n)}, it's ${w.duck}! I'm feeling so poorly today. It's ${w.time}, time for ${what(w)}. Take it and we'll both feel better!`,
        `Quack! ${hi(w.n)}, I'm ${w.duck}, and I'm feeling so sick. It's ${w.time}, time for ${what(w)}. Let's take it and get better together!`,
      ],
      late: (w) => [
        lead(w.n, `it's ${w.duck} again. I'm still feeling sick, and ${yourMed(w.med)} is waiting for you.`),
        lead(w.n, `I'm still feeling sick. ${cap(yourMed(w.med))} is waiting, please take it so we both feel better.`),
        `Oh no${thanks(w.n)}, I feel even sicker now. ${cap(yourMed(w.med))} is still waiting for you!`,
      ],
      taken: (w) => [
        `Thank you${thanks(w.n)}! I feel so much better now.`,
        `Quack quack, I'm all better! Thank you${thanks(w.n)}!`,
        `Yay${thanks(w.n)}! I feel so much better now. You're a star!`,
      ],
    },
    calm: {
      due: (w) => [
        `${hi(w.n)}, it's ${w.duck}. I'm not feeling well. It's ${w.time}, time for ${what(w)}.`,
        `${hi(w.n)}, ${w.duck} here. I feel a little sick. It's ${w.time}. Please take ${what(w)}.`,
      ],
      late: (w) => [
        lead(w.n, `I'm still not feeling well. ${cap(yourMed(w.med))} is waiting.`),
        lead(w.n, `it's ${w.duck} again. I still feel sick, and ${yourMed(w.med)} is still waiting.`),
      ],
      taken: (w) => [
        `Thank you${thanks(w.n)}. I feel better now.`,
        `Thank you${thanks(w.n)}. That helped, I feel much better.`,
      ],
    },
    strict: {
      due: (w) => [
        `${w.n ? `${w.n}! ` : ''}${w.duck} here, and I'm sick. It's ${w.time}. Take ${yourMed(w.med)} now${w.dose ? `, ${w.dose}` : ''}${w.how ? `, ${w.how}` : ''}. No excuses!`,
        `${w.n ? `${w.n}, listen up.` : 'Listen up.'} I'm ${w.duck}, and I'm feeling sick. It's ${w.time}. Take ${yourMed(w.med)} now${w.dose ? `, ${w.dose}` : ''}${w.how ? `, ${w.how}` : ''}. We both need it!`,
      ],
      late: (w) => [
        lead(w.n, `you're late! I'm getting sicker. Take ${yourMed(w.med)} now.`),
        `${w.duck} is still sick${thanks(w.n)}. ${cap(yourMed(w.med))} is still waiting. Take it now!`,
      ],
      taken: (w) => [
        `Good job${thanks(w.n)}. I feel better already. Same again at the next dose!`,
        `That's how it's done${thanks(w.n)}! I feel much better.`,
      ],
    },
  };
})();

const UR: Lines = (() => {
  const hi = (n: string | null) => (n ? `سلام ${n}!` : 'سلام!');
  const dose = (d: string) => (d ? ` (${d})` : '');
  const how = (h: string) => (h ? `، ${h}` : '');
  const nm = (n: string | null) => (n ? `${n}، ` : '');
  const th = (n: string | null) => (n ? ` ${n}` : '');
  return {
    cheerful: {
      due: (w) => [
        `${hi(w.n)} میں ${w.duck} ہوں! میری طبیعت بہت خراب ہے۔ ${w.time} ہو گئے ہیں، اپنی ${w.med}${dose(w.dose)} لینے کا وقت ہے${how(w.how)}۔ دوا لے لیں تو ہم دونوں ٹھیک ہو جائیں گے!`,
        `قیں قیں! ${hi(w.n)} میں ${w.duck} ہوں، اور آج میں بہت بیمار ہوں۔ ${w.time} ہو گئے ہیں، اپنی ${w.med}${dose(w.dose)} لے لیں${how(w.how)}۔ ہم دونوں جلدی ٹھیک ہو جائیں گے!`,
      ],
      late: (w) => [
        `${nm(w.n)}میری طبیعت ابھی بھی خراب ہے۔ آپ کی ${w.med} آپ کا انتظار کر رہی ہے۔`,
        `${nm(w.n)}میں ${w.duck} ہوں، میری طبیعت اور خراب ہو رہی ہے۔ پلیز اپنی ${w.med} لے لیں!`,
      ],
      taken: (w) => [`شکریہ${th(w.n)}! اب میری طبیعت بہت بہتر ہے۔`, `واہ${th(w.n)}! میں بالکل ٹھیک ہو گیا۔ شکریہ!`],
    },
    calm: {
      due: (w) => [
        `${hi(w.n)} میں ${w.duck} ہوں۔ میری طبیعت ٹھیک نہیں۔ ${w.time} ہو گئے ہیں، اپنی ${w.med}${dose(w.dose)} لینے کا وقت ہے${how(w.how)}۔`,
        `${hi(w.n)} ${w.duck} بول رہا ہوں۔ میں تھوڑا بیمار ہوں۔ ${w.time} ہو گئے ہیں، اپنی ${w.med}${dose(w.dose)} لے لیجیے${how(w.how)}۔`,
      ],
      late: (w) => [
        `${nm(w.n)}میری طبیعت اب بھی ٹھیک نہیں۔ آپ کی ${w.med} انتظار کر رہی ہے۔`,
        `${nm(w.n)}میں اب بھی بیمار ہوں۔ اپنی ${w.med} لے لیجیے۔`,
      ],
      taken: (w) => [`شکریہ${th(w.n)}۔ اب میں بہتر محسوس کر رہا ہوں۔`, `شکریہ${th(w.n)}۔ اب طبیعت بہتر ہے۔`],
    },
    strict: {
      due: (w) => [
        `${w.n ? `${w.n}! ` : ''}میں ${w.duck} ہوں، اور میں بیمار ہوں۔ ${w.time} ہو گئے ہیں۔ ابھی اپنی ${w.med}${dose(w.dose)} لیں${how(w.how)}۔ کوئی بہانہ نہیں!`,
        `${nm(w.n)}دھیان سے سنیں۔ میں ${w.duck} ہوں اور میری طبیعت خراب ہے۔ ${w.time} ہو گئے ہیں، فوراً اپنی ${w.med}${dose(w.dose)} لیں${how(w.how)}!`,
      ],
      late: (w) => [
        `${nm(w.n)}آپ لیٹ ہیں! میری طبیعت اور خراب ہو رہی ہے۔ ابھی اپنی ${w.med} لیں۔`,
        `${w.duck} اب بھی بیمار ہے${w.n ? `، ${w.n}` : ''}۔ آپ کی ${w.med} ابھی تک انتظار کر رہی ہے۔ فوراً لیں!`,
      ],
      taken: (w) => [`شاباش${th(w.n)}! میری طبیعت ٹھیک ہو گئی۔ اگلی خوراک بھی وقت پر!`, `بہت خوب${th(w.n)}! اب میں بہتر ہوں۔`],
    },
  };
})();

const HI: Lines = (() => {
  const hi = (n: string | null) => (n ? `नमस्ते ${n}!` : 'नमस्ते!');
  const dose = (d: string) => (d ? ` (${d})` : '');
  const how = (h: string) => (h ? `, ${h}` : '');
  const nm = (n: string | null) => (n ? `${n}, ` : '');
  const th = (n: string | null) => (n ? ` ${n}` : '');
  return {
    cheerful: {
      due: (w) => [
        `${hi(w.n)} मैं ${w.duck} हूँ! मेरी तबीयत बहुत खराब है। ${w.time} बज गए हैं, आपकी ${w.med}${dose(w.dose)} लेने का समय है${how(w.how)}। इसे ले लीजिए, फिर हम दोनों ठीक हो जाएँगे!`,
        `क्वैक! ${hi(w.n)} मैं ${w.duck} हूँ, और आज मैं बहुत बीमार हूँ। ${w.time} बज गए हैं, अपनी ${w.med}${dose(w.dose)} ले लीजिए${how(w.how)}। हम दोनों जल्दी ठीक हो जाएँगे!`,
      ],
      late: (w) => [
        `${nm(w.n)}मेरी तबीयत अभी भी खराब है। आपकी ${w.med} आपका इंतज़ार कर रही है।`,
        `${nm(w.n)}मैं ${w.duck} हूँ, मेरी तबीयत और बिगड़ रही है। प्लीज़ अपनी ${w.med} ले लीजिए!`,
      ],
      taken: (w) => [`धन्यवाद${th(w.n)}! अब मेरी तबीयत बहुत बेहतर है।`, `वाह${th(w.n)}! मैं बिल्कुल ठीक हो गया। धन्यवाद!`],
    },
    calm: {
      due: (w) => [
        `${hi(w.n)} मैं ${w.duck} हूँ। मेरी तबीयत ठीक नहीं है। ${w.time} बज गए हैं, आपकी ${w.med}${dose(w.dose)} लेने का समय है${how(w.how)}।`,
        `${hi(w.n)} ${w.duck} बोल रहा हूँ। मैं थोड़ा बीमार हूँ। ${w.time} बज गए हैं, अपनी ${w.med}${dose(w.dose)} ले लीजिए${how(w.how)}।`,
      ],
      late: (w) => [
        `${nm(w.n)}मेरी तबीयत अब भी ठीक नहीं है। आपकी ${w.med} इंतज़ार कर रही है।`,
        `${nm(w.n)}मैं अब भी बीमार हूँ। अपनी ${w.med} ले लीजिए।`,
      ],
      taken: (w) => [`धन्यवाद${th(w.n)}। अब मैं बेहतर महसूस कर रहा हूँ।`, `धन्यवाद${th(w.n)}। अब तबीयत बेहतर है।`],
    },
    strict: {
      due: (w) => [
        `${w.n ? `${w.n}! ` : ''}मैं ${w.duck} हूँ, और मैं बीमार हूँ। ${w.time} बज गए हैं। अभी अपनी ${w.med}${dose(w.dose)} लीजिए${how(w.how)}। कोई बहाना नहीं!`,
        `${nm(w.n)}ध्यान से सुनिए। मैं ${w.duck} हूँ और मेरी तबीयत खराब है। ${w.time} बज गए हैं, तुरंत अपनी ${w.med}${dose(w.dose)} लीजिए${how(w.how)}!`,
      ],
      late: (w) => [
        `${nm(w.n)}आप लेट हैं! मेरी तबीयत और बिगड़ रही है। अभी अपनी ${w.med} लीजिए।`,
        `${w.duck} अब भी बीमार है${w.n ? `, ${w.n}` : ''}। आपकी ${w.med} अभी तक इंतज़ार कर रही है। तुरंत लीजिए!`,
      ],
      taken: (w) => [`शाबाश${th(w.n)}! मेरी तबीयत ठीक हो गई। अगली खुराक भी समय पर!`, `बहुत बढ़िया${th(w.n)}! अब मैं बेहतर हूँ।`],
    },
  };
})();

/** Arabic avoids words that only fit a man or only a woman when speaking to the user. */
const AR: Lines = (() => {
  const hi = (n: string | null) => (n ? `مرحبًا يا ${n}!` : 'مرحبًا!');
  const dose = (d: string) => (d ? ` (${d})` : '');
  const how = (h: string) => (h ? `، ${h}` : '');
  const nm = (n: string | null) => (n ? `${n}، ` : '');
  const th = (n: string | null) => (n ? ` يا ${n}` : '');
  return {
    cheerful: {
      due: (w) => [
        `${hi(w.n)} أنا ${w.duck}! أشعر بتعب شديد. الساعة ${w.time}، حان وقت دوائك ${w.med}${dose(w.dose)}${how(w.how)}. بعد الدواء سنتحسن معًا!`,
        `كواك! ${hi(w.n)} أنا ${w.duck}، وأنا مريض جدًا اليوم. الساعة ${w.time}، حان وقت ${w.med}${dose(w.dose)}${how(w.how)}. هيا نتحسن معًا!`,
      ],
      late: (w) => [
        `${nm(w.n)}ما زلت أشعر بالتعب. دواؤك ${w.med} في انتظارك.`,
        `${nm(w.n)}أنا ${w.duck}، وتعبي يزداد. ${w.med} ما زال في انتظارك!`,
      ],
      taken: (w) => [`شكرًا${th(w.n)}! أشعر الآن بتحسن كبير.`, `رائع${th(w.n)}! لقد تعافيت تمامًا. شكرًا لك!`],
    },
    calm: {
      due: (w) => [
        `${hi(w.n)} أنا ${w.duck}. لست على ما يرام. الساعة ${w.time}، حان وقت دوائك ${w.med}${dose(w.dose)}${how(w.how)}.`,
        `${hi(w.n)} معك ${w.duck}. أشعر ببعض التعب. الساعة ${w.time}، وقت ${w.med}${dose(w.dose)}${how(w.how)}.`,
      ],
      late: (w) => [
        `${nm(w.n)}ما زلت لست على ما يرام. دواؤك ${w.med} في انتظارك.`,
        `${nm(w.n)}ما زلت متعبًا. ${w.med} ما زال في انتظارك.`,
      ],
      taken: (w) => [`شكرًا${th(w.n)}. أشعر بتحسن الآن.`, `شكرًا${th(w.n)}. صرت أفضل بكثير.`],
    },
    strict: {
      due: (w) => [
        `${w.n ? `${w.n}! ` : ''}أنا ${w.duck}، وأنا مريض. الساعة ${w.time}. يجب تناول ${w.med}${dose(w.dose)} الآن${how(w.how)}. بلا أعذار!`,
        `${nm(w.n)}${w.duck} مريض والوقت يمر. الساعة ${w.time}، ${w.med}${dose(w.dose)}${how(w.how)}، الآن وفورًا!`,
      ],
      late: (w) => [
        `${nm(w.n)}لقد تأخرت! تعبي يزداد. يجب تناول ${w.med} الآن.`,
        `${w.duck} ما زال مريضًا${th(w.n)}. ${w.med} ما زال ينتظر. الآن، من فضلك!`,
      ],
      taken: (w) => [`عمل رائع${th(w.n)}! تحسنت حالتي. والجرعة القادمة في وقتها أيضًا!`, `هكذا تكون الأمور${th(w.n)}! أنا أفضل الآن.`],
    },
  };
})();

const ES: Lines = (() => {
  const hi = (n: string | null) => (n ? `¡Hola, ${n}!` : '¡Hola!');
  const extra = (w: Words) => `${w.dose ? `, ${w.dose}` : ''}${w.how ? `, ${w.how}` : ''}`;
  const lead = (n: string | null, rest: string) => cap(n ? `${n}, ${rest}` : rest);
  const th = (n: string | null) => (n ? `, ${n}` : '');
  return {
    cheerful: {
      due: (w) => [
        `${hi(w.n)} Soy ${w.duck} y me siento fatal. ${esClock(w.time)}, es hora de tu ${w.med}${extra(w)}. ¡Así los dos nos sentiremos mejor!`,
        `¡Cuac! ${hi(w.n)} Soy ${w.duck} y hoy me encuentro muy mal. ${esClock(w.time)}, toca tu ${w.med}${extra(w)}. ¡Juntos nos pondremos bien!`,
      ],
      late: (w) => [
        lead(w.n, `sigo sintiéndome fatal. Tu ${w.med} te está esperando.`),
        lead(w.n, `soy ${w.duck} otra vez y me siento cada vez peor. ¡Por favor, toma tu ${w.med}!`),
      ],
      taken: (w) => [`¡Gracias${th(w.n)}! Ya me siento mucho mejor.`, `¡Cuac, cuac${th(w.n)}! Estoy como nuevo. ¡Gracias!`],
    },
    calm: {
      due: (w) => [
        `${hi(w.n)} Soy ${w.duck}. No me encuentro bien. ${esClock(w.time)}, es hora de tu ${w.med}${extra(w)}.`,
        `${hi(w.n)} Aquí ${w.duck}. Me siento un poco mal. ${esClock(w.time)}, toca tu ${w.med}${extra(w)}.`,
      ],
      late: (w) => [
        lead(w.n, `sigo sin encontrarme bien. Tu ${w.med} te espera.`),
        lead(w.n, `todavía me siento mal. Tu ${w.med} sigue esperando.`),
      ],
      taken: (w) => [`Gracias${th(w.n)}. Ya me siento mejor.`, `Gracias${th(w.n)}. Me encuentro mucho mejor.`],
    },
    strict: {
      due: (w) => [
        `${w.n ? `¡${w.n}! ` : ''}Soy ${w.duck} y estoy enfermo. ${esClock(w.time)}. Toma tu ${w.med} ahora${extra(w)}. ¡Sin excusas!`,
        `${lead(w.n, 'escucha bien.')} Soy ${w.duck} y me siento fatal. ${esClock(w.time)}: tu ${w.med}${extra(w)}, ¡ya mismo!`,
      ],
      late: (w) => [
        lead(w.n, `¡llegas tarde! Cada vez me siento peor. Toma tu ${w.med} ahora.`),
        `${w.duck} sigue enfermo${th(w.n)}. Tu ${w.med} sigue esperando. ¡Ahora mismo!`,
      ],
      taken: (w) => [`¡Buen trabajo${th(w.n)}! Ya me siento mejor. ¡La próxima dosis, también a tiempo!`, `¡Así se hace${th(w.n)}! Estoy mucho mejor.`],
    },
  };
})();

const LINES: Record<DuckLanguage, Lines> = { en: EN, ur: UR, hi: HI, ar: AR, es: ES };

function cleanName(name: string | null | undefined): string | null {
  const n = (name ?? '').trim();
  return n ? n : null;
}

/**
 * The sentence Dosey says and shows when a dose is due, or still waiting (`stage: 'late'`).
 * Dosey greets the user by name, feels sick, and asks for the medicine so both get better.
 */
export function reminderMessage({
  medicine,
  time,
  tone,
  language,
  duckName,
  userName,
  stage = 'due',
  seed,
}: ReminderInput): string {
  const lines = LINES[language] ?? LINES.en;
  const words: Words = {
    n: cleanName(userName),
    duck: duckName.trim() || 'Dosey',
    time,
    med: medicineLabel(medicine),
    dose: doseWords(medicine, language),
    how: instructionText(medicine, language),
  };
  const s = seed ?? hashSeed(`${medicine.name}|${time}|${new Date().toDateString()}`);
  return pick((lines[tone] ?? lines.cheerful)[stage](words), s);
}

/** What Dosey says once the dose is taken: thankful and feeling better. */
export function takenMessage({
  tone,
  language,
  duckName,
  userName,
  seed = Math.floor(Math.random() * 1000),
}: Pick<ReminderInput, 'tone' | 'language' | 'duckName' | 'userName' | 'seed'>): string {
  const lines = LINES[language] ?? LINES.en;
  const words: Words = { n: cleanName(userName), duck: duckName.trim() || 'Dosey', time: '', med: '', dose: '', how: '' };
  return pick((lines[tone] ?? lines.cheerful).taken(words), seed);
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

/** Dosey's line on the Today screen. Dosey feels sick while a dose waits and better once it's taken. */
export function moodLine(mood: DuckMood, tone: DoseyTone, duckName: string, userName?: string | null): string {
  const n = cleanName(userName);
  const lines: Record<DuckMood, Record<DoseyTone, string>> = {
    happy: {
      cheerful: 'All caught up for now, and I feel good. Splash time!',
      calm: 'You are all caught up. I feel well.',
      strict: 'Good. Keep it that way.',
    },
    reminding: {
      cheerful: "A dose is ready, and I'm feeling sick. Waddle over!",
      calm: 'A dose is due. I feel a little unwell.',
      strict: "A dose is due. I'm sick until you take it.",
    },
    worried: {
      cheerful: cap(`${n ? `${n}, ` : ''}I'm still feeling sick... did you forget one?`),
      calm: 'One dose is running late, and I still feel unwell.',
      strict: 'You are late, and I am getting sicker. Take it now.',
    },
    sleepy: {
      cheerful: `${duckName} is relaxing. Nothing due right now.`,
      calm: 'Nothing due right now.',
      strict: 'Nothing due. Stay ready.',
    },
    proud: {
      cheerful: `Every dose on time today${n ? `, ${n}` : ''}. I feel so good I could fly!`,
      calm: 'Every dose taken today. I feel great. Well done.',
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
