import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import {
  addMonths,
  dateKey,
  from12Hour,
  monthGrid,
  parseDateKey,
  to12Hour,
  uses24HourClock,
  wrapIndex,
} from '@/lib/pickers';
import { WEEKDAYS } from '@/lib/schedule';
import { radius, spacing, useTheme } from '@/theme';

import { IconButton } from './button';
import { DialogButtons, DialogFrame, DialogTitle } from './dialog';
import { AppText } from './text';

const CANCEL = { text: 'Cancel', style: 'cancel' as const };
const DONE = { text: 'Done' };

/** Row height and how many rows show, growing with the phone's text size. */
function useWheelSize() {
  const { fontScale } = useWindowDimensions();
  const scale = Math.min(Math.max(fontScale, 1), 2);
  return { itemHeight: Math.round(48 * scale), rows: scale >= 1.5 ? 3 : 5 };
}

/**
 * One scrolling column of a time picker. The row in the blue band is the value.
 * For screen readers the column is one "adjustable" control: swipe up or down to
 * change it, and it reads out the value.
 */
function Wheel({
  label,
  values,
  spoken,
  index,
  onChange,
  width,
}: {
  label: string;
  values: string[];
  /** What a screen reader says for a value, when it differs from what's shown. */
  spoken?: (i: number) => string;
  index: number;
  onChange: (index: number) => void;
  width: number;
}) {
  const { colors } = useTheme();
  const { itemHeight, rows } = useWheelSize();
  const still = useReducedMotion();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const shown = useRef(index);
  const [center, setCenter] = useState(index);
  const pad = ((rows - 1) / 2) * itemHeight;

  // A change from outside (a screen reader step, AM/PM) moves the wheel to match.
  useEffect(() => {
    if (index === shown.current) return;
    shown.current = index;
    setCenter(index);
    scroll.current?.scrollTo({ y: index * itemHeight, animated: !still });
  }, [index, itemHeight, still]);

  function settle(y: number) {
    const i = Math.min(values.length - 1, Math.max(0, Math.round(y / itemHeight)));
    if (i === shown.current) return;
    shown.current = i;
    setCenter(i);
    onChange(i);
  }

  function step(delta: number) {
    const i = wrapIndex(index + delta, values.length);
    onChange(i);
  }

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: spoken ? spoken(index) : values[index] }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      style={{ width, height: itemHeight * rows }}>
      {/* The band that marks the chosen row. */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: pad,
          height: itemHeight,
          borderRadius: radius.md,
          backgroundColor: colors.primarySoft,
        }}
      />
      <ScrollView
        ref={scroll}
        showsVerticalScrollIndicator={false}
        snapToInterval={itemHeight}
        decelerationRate="fast"
        contentOffset={{ x: 0, y: index * itemHeight }}
        contentContainerStyle={{ paddingVertical: pad }}
        onContentSizeChange={() => scroll.current?.scrollTo({ y: shown.current * itemHeight, animated: false })}
        scrollEventThrottle={16}
        onScroll={(e) => settle(e.nativeEvent.contentOffset.y)}
        onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.y)}
        importantForAccessibility="no-hide-descendants">
        {values.map((v, i) => (
          <Pressable
            key={v}
            onPress={() => {
              scroll.current?.scrollTo({ y: i * itemHeight, animated: !still });
              settle(i * itemHeight);
            }}
            style={{ height: itemHeight, alignItems: 'center', justifyContent: 'center' }}>
            <AppText
              variant="headline"
              color={i === center ? 'onPrimarySoft' : 'textMuted'}
              style={{ opacity: Math.abs(i - center) > 1 ? 0.55 : 1 }}>
              {v}
            </AppText>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

/** AM / PM as two stacked round toggles, read as a choice of two. */
function MeridiemToggle({ pm, onChange }: { pm: boolean; onChange: (pm: boolean) => void }) {
  const { colors } = useTheme();
  const { itemHeight } = useWheelSize();
  const options = [
    { value: false, label: 'AM' },
    { value: true, label: 'PM' },
  ];
  return (
    <View accessibilityRole="radiogroup" style={{ gap: spacing.sm, justifyContent: 'center' }}>
      {options.map((o) => {
        const selected = o.value === pm;
        return (
          <Pressable
            key={o.label}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            onPress={() => onChange(o.value)}
            style={({ pressed }) => ({
              minWidth: 64,
              minHeight: Math.max(48, itemHeight),
              paddingHorizontal: spacing.md,
              borderRadius: radius.full,
              borderWidth: 1.5,
              borderColor: selected ? colors.primary : colors.border,
              backgroundColor: selected ? colors.primarySoft : pressed ? colors.surfaceSunken : colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            })}>
            <AppText variant="label" color={selected ? 'onPrimarySoft' : 'text'}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const MINUTES = Array.from({ length: 60 }, (_, i) => pad2(i));
const HOURS_24 = Array.from({ length: 24 }, (_, i) => pad2(i));
const HOURS_12 = Array.from({ length: 12 }, (_, i) => String(i + 1));

/**
 * DoseDuck's time picker: hour and minute wheels in the app's colours, with AM/PM
 * when times read that way. Nothing changes until Done; Back and Cancel leave the
 * time as it was.
 */
export function TimePickerDialog({
  visible,
  title = 'Reminder time',
  hour,
  minute,
  onCancel,
  onDone,
}: {
  visible: boolean;
  title?: string;
  hour: number;
  minute: number;
  onCancel: () => void;
  onDone: (hour: number, minute: number) => void;
}) {
  return (
    <DialogFrame visible={visible} onDismiss={onCancel}>
      {/* Mounted fresh on each open, so it starts from the time being edited. */}
      {visible ? <TimePickerBody title={title} hour={hour} minute={minute} onCancel={onCancel} onDone={onDone} /> : null}
    </DialogFrame>
  );
}

function TimePickerBody({
  title,
  hour,
  minute,
  onCancel,
  onDone,
}: {
  title: string;
  hour: number;
  minute: number;
  onCancel: () => void;
  onDone: (hour: number, minute: number) => void;
}) {
  const [h, setH] = useState(hour);
  const [m, setM] = useState(minute);
  const twentyFour = useMemo(() => uses24HourClock(), []);
  const { width, fontScale } = useWindowDimensions();
  const { hour12, pm } = to12Hour(h);
  const wheelWidth = Math.min(110, Math.max(72, (width - 200) / 3)) * Math.min(Math.max(fontScale, 1), 1.4);

  return (
    <>
      <ScrollView
        style={{ flexGrow: 0, flexShrink: 1 }}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.lg }}
        bounces={false}>
        <View style={{ paddingHorizontal: spacing.sm }}>
          <DialogTitle focusKey={title}>{title}</DialogTitle>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm }}>
          {twentyFour ? (
            <Wheel label="Hour" values={HOURS_24} index={h} onChange={setH} width={wheelWidth} />
          ) : (
            <Wheel
              label="Hour"
              values={HOURS_12}
              index={hour12 - 1}
              onChange={(i) => setH(from12Hour(i + 1, pm))}
              width={wheelWidth}
            />
          )}
          <AppText variant="title" color="textMuted" importantForAccessibility="no">
            :
          </AppText>
          <Wheel label="Minute" values={MINUTES} index={m} onChange={setM} width={wheelWidth} />
          {twentyFour ? null : <MeridiemToggle pm={pm} onChange={(next) => setH(from12Hour(hour12, next))} />}
        </View>
      </ScrollView>
      <DialogButtons
        buttons={[CANCEL, DONE]}
        keyPrefix="time"
        onChoose={(b) => (b === DONE ? onDone(h, m) : onCancel())}
      />
    </>
  );
}

const longDate = (key: string) => {
  const { year, month, day } = parseDateKey(key);
  return new Date(year, month - 1, day).toLocaleDateString([], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

/**
 * DoseDuck's date picker: a month calendar in the app's colours. Days before
 * `minimum` can't be picked. Nothing changes until Done.
 */
export function DatePickerDialog({
  visible,
  title = 'Pick a day',
  value,
  minimum,
  today,
  onCancel,
  onDone,
}: {
  visible: boolean;
  title?: string;
  /** "YYYY-MM-DD". */
  value: string;
  minimum?: string;
  today: string;
  onCancel: () => void;
  onDone: (value: string) => void;
}) {
  return (
    <DialogFrame visible={visible} onDismiss={onCancel} maxWidth={440}>
      {visible ? (
        <DatePickerBody title={title} value={value} minimum={minimum} today={today} onCancel={onCancel} onDone={onDone} />
      ) : null}
    </DialogFrame>
  );
}

function DatePickerBody({
  title,
  value,
  minimum,
  today,
  onCancel,
  onDone,
}: {
  title: string;
  value: string;
  minimum?: string;
  today: string;
  onCancel: () => void;
  onDone: (value: string) => void;
}) {
  const { colors } = useTheme();
  const [picked, setPicked] = useState(value);
  const [page, setPage] = useState(() => parseDateKey(value));

  const weeks = monthGrid(page.year, page.month);
  const monthTitle = new Date(page.year, page.month - 1, 1).toLocaleDateString([], { month: 'long', year: 'numeric' });
  const min = minimum ? parseDateKey(minimum) : null;
  const canGoBack = !min || page.year * 12 + page.month > min.year * 12 + min.month;
  const turn = (delta: number) => setPage((p) => ({ ...addMonths(p.year, p.month, delta), day: 1 }));

  return (
    <>
      <ScrollView
        style={{ flexGrow: 0, flexShrink: 1 }}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.md }}
        bounces={false}>
        <View style={{ paddingHorizontal: spacing.sm }}>
          <DialogTitle focusKey={title}>{title}</DialogTitle>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <IconButton icon="chevronLeft" label="Previous month" onPress={() => turn(-1)} disabled={!canGoBack} />
          <AppText
            variant="subtitle"
            center
            style={{ flex: 1 }}
            accessibilityLiveRegion="polite">
            {monthTitle}
          </AppText>
          <IconButton icon="chevron" label="Next month" onPress={() => turn(1)} />
        </View>
        <View style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants">
            {WEEKDAYS.map((d) => (
              <AppText key={d.value} variant="caption" muted center style={{ flex: 1 }} maxFontSizeMultiplier={1.5}>
                {d.short}
              </AppText>
            ))}
          </View>
          {weeks.map((week, w) => (
            <View key={w} style={{ flexDirection: 'row' }}>
              {week.map((day, i) => {
                if (day === null) return <View key={i} style={{ flex: 1, aspectRatio: 1 }} />;
                const key = dateKey(page.year, page.month, day);
                const selected = key === picked;
                const disabled = !!minimum && key < minimum;
                const isToday = key === today;
                return (
                  <View key={i} style={{ flex: 1, aspectRatio: 1, padding: 2 }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${longDate(key)}${isToday ? ', today' : ''}`}
                      accessibilityState={{ selected, disabled }}
                      disabled={disabled}
                      onPress={() => setPicked(key)}
                      style={({ pressed }) => ({
                        flex: 1,
                        borderRadius: radius.full,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: selected ? colors.primary : pressed ? colors.surfaceSunken : 'transparent',
                        borderWidth: isToday && !selected ? 1.5 : 0,
                        borderColor: colors.primary,
                        opacity: disabled ? 0.35 : 1,
                      })}>
                      <AppText
                        variant="bodyStrong"
                        color={selected ? 'onPrimary' : 'text'}
                        maxFontSizeMultiplier={1.5}>
                        {day}
                      </AppText>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
        <AppText variant="body" muted center>
          {longDate(picked)}
        </AppText>
      </ScrollView>
      <DialogButtons
        buttons={[CANCEL, DONE]}
        keyPrefix="date"
        onChoose={(b) => (b === DONE ? onDone(picked) : onCancel())}
      />
    </>
  );
}
