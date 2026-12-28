import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import type { ColorValue, StyleProp, ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

/**
 * Every icon in DoseDuck, by meaning. Android draws Material Symbols (Rounded
 * outline, from the font expo-symbols ships); iOS draws the matching SF Symbol.
 * Screens use these names only, so the whole app swaps icons in one place.
 */
const ICONS = {
  today: { ios: 'sun.max', android: 'today' },
  medicines: { ios: 'pills', android: 'medication' },
  settings: { ios: 'gearshape', android: 'settings' },
  add: { ios: 'plus', android: 'add' },
  check: { ios: 'checkmark', android: 'check' },
  close: { ios: 'xmark', android: 'close' },
  back: { ios: 'chevron.left', android: 'arrow_back' },
  chevronLeft: { ios: 'chevron.left', android: 'chevron_left' },
  chevron: { ios: 'chevron.right', android: 'chevron_right' },
  snooze: { ios: 'zzz', android: 'snooze' },
  skip: { ios: 'forward.end', android: 'skip_next' },
  undo: { ios: 'arrow.uturn.backward', android: 'undo' },
  speaker: { ios: 'speaker.wave.2', android: 'volume_up' },
  replay: { ios: 'arrow.clockwise', android: 'restart_alt' },
  mic: { ios: 'mic', android: 'mic' },
  play: { ios: 'play.fill', android: 'play_arrow' },
  stop: { ios: 'stop.fill', android: 'stop' },
  delete: { ios: 'trash', android: 'delete' },
  edit: { ios: 'pencil', android: 'edit' },
  time: { ios: 'clock', android: 'schedule' },
  alarm: { ios: 'alarm', android: 'alarm' },
  bell: { ios: 'bell', android: 'notifications' },
  bellRing: { ios: 'bell.badge', android: 'notifications_active' },
  battery: { ios: 'battery.100', android: 'battery_full' },
  fullScreen: { ios: 'iphone', android: 'phone_android' },
  pause: { ios: 'pause', android: 'pause' },
  warning: { ios: 'exclamationmark.triangle', android: 'warning' },
  info: { ios: 'info.circle', android: 'info' },
  refill: { ios: 'shippingbox', android: 'inventory_2' },
  language: { ios: 'globe', android: 'language' },
  voice: { ios: 'waveform', android: 'record_voice_over' },
  tone: { ios: 'face.smiling', android: 'sentiment_satisfied' },
  account: { ios: 'person.crop.circle', android: 'account_circle' },
  signOut: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout' },
  mail: { ios: 'envelope', android: 'mail' },
  lock: { ios: 'lock', android: 'lock' },
  web: { ios: 'globe', android: 'public' },
  help: { ios: 'questionmark.circle', android: 'help' },
  terms: { ios: 'doc.text', android: 'description' },
  deleteData: { ios: 'person.crop.circle.badge.xmark', android: 'person_remove' },
  key: { ios: 'key', android: 'key' },
  star: { ios: 'star', android: 'star' },
  verified: { ios: 'checkmark.seal', android: 'verified' },
  bedtime: { ios: 'moon', android: 'bedtime' },
  themeAuto: { ios: 'circle.lefthalf.filled', android: 'brightness_auto' },
  themeLight: { ios: 'sun.max', android: 'light_mode' },
  themeDark: { ios: 'moon', android: 'dark_mode' },
  history: { ios: 'clock.arrow.circlepath', android: 'history' },
  offline: { ios: 'icloud.slash', android: 'cloud_off' },
  // Family flock
  flock: { ios: 'person.2', android: 'group' },
  personAdd: { ios: 'person.badge.plus', android: 'person_add' },
  share: { ios: 'square.and.arrow.up', android: 'share' },
  streak: { ios: 'flame.fill', android: 'local_fire_department' },
  calendar: { ios: 'calendar', android: 'calendar_month' },
  trophy: { ios: 'trophy', android: 'emoji_events' },
  medal: { ios: 'rosette', android: 'workspace_premium' },
  celebrate: { ios: 'party.popper', android: 'celebration' },
  pond: { ios: 'drop', android: 'water' },
  forward: { ios: 'chevron.right', android: 'arrow_forward' },
  // Medicine forms
  tablet: { ios: 'pills', android: 'pill' },
  capsule: { ios: 'capsule', android: 'medication' },
  syrup: { ios: 'drop.fill', android: 'medication_liquid' },
  injection: { ios: 'syringe', android: 'syringe' },
  inhaler: { ios: 'lungs', android: 'pulmonology' },
  drops: { ios: 'drop', android: 'water_drop' },
  cream: { ios: 'hands.sparkles', android: 'sanitizer' },
  otherForm: { ios: 'cross.case', android: 'medical_services' },
} as const satisfies Record<string, { ios: SFSymbol; android: AndroidSymbol }>;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 24,
  color,
  style,
}: {
  name: IconName;
  size?: number;
  color?: ColorValue;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <SymbolView
      name={ICONS[name]}
      size={size}
      tintColor={color ?? colors.text}
      style={style}
      // Decorative: the label next to it carries the meaning.
      accessible={false}
      importantForAccessibility="no"
    />
  );
}
