import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, Switch, View } from 'react-native';

import { Screen } from '@/components/screen';
import {
  AppText,
  Banner,
  Button,
  Card,
  Chip,
  ChipRow,
  DayToggle,
  ErrorText,
  Field,
  Icon,
  IconButton,
  ListRow,
  Section,
} from '@/components/ui';
import { VoiceRecorder } from '@/components/voice-recorder';
import { deleteMedicine, saveMedicine, type ScheduleDraft } from '@/lib/api';
import type { MedicineForm } from '@/lib/database.types';
import { FORMS, INSTRUCTION_OPTIONS, reminderMessage } from '@/lib/dosey';
import { requestNotificationPermission } from '@/lib/reminders';
import { formatScheduleTime, localDateString, parseTime, toTimeString, WEEKDAYS } from '@/lib/schedule';
import {
  deleteOwnVoice,
  hasOwnVoice,
  playOwnVoice,
  playUri,
  saveRecording,
  speakAsDosey,
  stopVoice,
} from '@/lib/voice';
import { useData } from '@/providers/data-provider';
import { medicineColors, radius, spacing, useTheme } from '@/theme';
import { showDialog } from '@/lib/dialog';

export default function MedicineEditor() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const { medicines, profile, refresh } = useData();
  const existing = useMemo(() => medicines.find((m) => m.id === id), [medicines, id]);

  const [name, setName] = useState(existing?.name ?? '');
  const [strength, setStrength] = useState(existing?.strength ?? '');
  const [form, setForm] = useState<MedicineForm>(existing?.form ?? 'tablet');
  const [doseAmount, setDoseAmount] = useState(existing?.dose_amount ?? '1');
  const [instructions, setInstructions] = useState<string[]>(existing?.instructions ?? []);
  const [pillCount, setPillCount] = useState(existing?.pill_count?.toString() ?? '');
  const [color, setColor] = useState(existing?.color ?? medicineColors[0]);
  const [active, setActive] = useState(existing?.active ?? true);
  // Last day of a course (antibiotics, a week of drops). Null means it goes on with no end.
  const [endDate, setEndDate] = useState<string | null>(existing?.end_date ?? null);
  const [iosEndPicker, setIosEndPicker] = useState(false);
  const [schedules, setSchedules] = useState<ScheduleDraft[]>(
    existing?.schedules.map((s) => ({ time_of_day: s.time_of_day, weekdays: s.weekdays })) ?? [
      { time_of_day: '08:00:00', weekdays: [] },
    ],
  );
  const [pendingVoice, setPendingVoice] = useState<string | null>(null);
  const [voiceSaved, setVoiceSaved] = useState(() => (!isNew && id ? hasOwnVoice(id) : false));
  const [iosPickerIndex, setIosPickerIndex] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => stopVoice(), []);

  if (!isNew && !existing) {
    return (
      <Screen edges={['bottom']}>
        <AppText muted>This medicine was not found.</AppText>
      </Screen>
    );
  }

  function toggle<T>(list: T[], value: T): T[] {
    return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  }

  function setTime(index: number, date: Date) {
    setSchedules((prev) =>
      prev.map((s, i) =>
        i === index ? { ...s, time_of_day: toTimeString(date.getHours(), date.getMinutes()) } : s,
      ),
    );
  }

  function pickTime(index: number) {
    const { hour, minute } = parseTime(schedules[index].time_of_day);
    const value = new Date();
    value.setHours(hour, minute, 0, 0);
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value,
        mode: 'time',
        onValueChange: (_event, date) => setTime(index, date),
      });
    } else {
      setIosPickerIndex(iosPickerIndex === index ? null : index);
    }
  }

  /** "2026-12-24" as a Date at local midnight. */
  const dayFrom = (value: string) => new Date(`${value}T00:00:00`);
  const startDate = existing?.start_date ?? localDateString(new Date());
  const firstEndDay = (() => {
    const today = localDateString(new Date());
    return startDate > today ? startDate : today;
  })();

  function pickEndDate() {
    const value = dayFrom(endDate ?? firstEndDay);
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value,
        mode: 'date',
        minimumDate: dayFrom(firstEndDay),
        onValueChange: (_event, date) => setEndDate(localDateString(date)),
      });
    } else {
      setIosEndPicker((open) => !open);
    }
  }

  function addTime() {
    const last = schedules[schedules.length - 1];
    const next = last ? (parseTime(last.time_of_day).hour + 12) % 24 : 8;
    setSchedules([...schedules, { time_of_day: toTimeString(next, 0), weekdays: last?.weekdays ?? [] }]);
  }

  function preview() {
    if (!profile) return;
    const medicineId = existing?.id;
    if (profile.voice_mode === 'own_first' && pendingVoice) {
      playUri(pendingVoice);
      return;
    }
    if (profile.voice_mode === 'own_first' && medicineId && voiceSaved) {
      playOwnVoice(medicineId);
      return;
    }
    const firstTime = schedules[0] ? formatScheduleTime(schedules[0].time_of_day) : '8:00';
    speakAsDosey(
      reminderMessage({
        medicine: { name: name || 'your medicine', strength, dose_amount: doseAmount, form, instructions },
        time: firstTime,
        tone: profile.tone,
        language: profile.language,
        duckName: profile.duck_name,
        userName: profile.display_name,
      }),
      profile.language,
    );
  }

  async function onSave() {
    setError(null);
    if (!name.trim()) return setError('Give the medicine a name.');
    if (schedules.length === 0) return setError('Add at least one reminder time.');
    const count = pillCount.trim() === '' ? null : Number(pillCount);
    if (count !== null && (!Number.isInteger(count) || count < 0)) {
      return setError('Pills left must be a whole number.');
    }
    const unique = new Set(schedules.map((s) => s.time_of_day));
    if (unique.size !== schedules.length) return setError('Two reminders have the same time.');
    if (endDate && endDate < startDate) return setError('The last day can’t be before the first day.');

    setSaving(true);
    try {
      const saved = await saveMedicine(
        {
          id: existing?.id,
          name: name.trim(),
          strength: strength.trim() || null,
          form,
          dose_amount: doseAmount.trim() || '1',
          instructions,
          pill_count: count,
          color,
          active,
          end_date: endDate,
          // The phone's own date: the database's default is the server's (UTC) date, which
          // would hide today's doses for people west of UTC who add a medicine in the evening.
          ...(existing ? {} : { start_date: startDate }),
        },
        schedules,
      );
      if (pendingVoice) saveRecording(pendingVoice, saved.id);
      // First medicine: ask for notifications now, when the reason is clear.
      await requestNotificationPermission().catch(() => false);
      await refresh();
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  function onDelete() {
    if (!existing) return;
    showDialog('Delete medicine?', `${existing.name} and its history will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteMedicine(existing.id);
          } catch (e) {
            // Offline: medicine changes need a connection (only dose answers are queued).
            showDialog('Could not delete', e instanceof Error ? e.message : String(e));
            return;
          }
          deleteOwnVoice(existing.id);
          await refresh();
          router.back();
        },
      },
    ]);
  }

  // Keep a colour picked before the palette changed selectable.
  const swatches: readonly string[] = (medicineColors as readonly string[]).includes(color) ? medicineColors : [color, ...medicineColors];

  return (
    <Screen
      edges={['bottom']}
      footer={
        <>
          <ErrorText message={error} />
          <Button title={isNew ? 'Save medicine' : 'Save changes'} size="lg" onPress={onSave} loading={saving} />
        </>
      }>
      <Stack.Screen options={{ title: isNew ? 'New medicine' : 'Edit medicine' }} />

      <Field label="Medicine name" value={name} onChangeText={setName} placeholder="Metformin" autoFocus={isNew} />
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Field label="Strength" value={strength} onChangeText={setStrength} placeholder="500 mg" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Dose" value={doseAmount} onChangeText={setDoseAmount} placeholder="1" />
        </View>
      </View>

      <Section title="Form">
        <ChipRow>
          {FORMS.map((f) => (
            <Chip key={f.value} label={f.label} icon={f.icon} selected={form === f.value} onPress={() => setForm(f.value)} />
          ))}
        </ChipRow>
      </Section>

      <Section title="Colour">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
          {swatches.map((c, i) => {
            const on = color === c;
            return (
              <Pressable
                key={c}
                accessibilityRole="radio"
                accessibilityLabel={`Colour ${i + 1}`}
                accessibilityState={{ selected: on }}
                onPress={() => setColor(c)}
                hitSlop={4}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: radius.full,
                  backgroundColor: c,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: on ? 3 : 0,
                  borderColor: colors.text,
                }}>
                {on ? <Icon name="check" size={20} color="#FFFFFF" /> : null}
              </Pressable>
            );
          })}
        </View>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            backgroundColor: colors.surfaceAlt,
            borderRadius: radius.md,
            padding: spacing.sm,
            paddingRight: spacing.md,
          }}>
          <View
            style={{
              width: 46,
              height: 46,
              borderRadius: radius.md,
              backgroundColor: `${color}22`,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Icon name={FORMS.find((f) => f.value === form)?.icon ?? 'otherForm'} size={25} color={color} />
          </View>
          <AppText variant="caption" muted style={{ flex: 1 }}>
            Your medicine list and Today&apos;s doses show this colour, so you can tell medicines apart at a glance.
          </AppText>
        </View>
      </Section>

      <Section title="Reminder times">
        {schedules.map((s, index) => (
          <Card key={index} style={{ padding: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Pressable
                onPress={() => pickTime(index)}
                accessibilityRole="button"
                accessibilityLabel={`Reminder at ${formatScheduleTime(s.time_of_day)}. Change time.`}
                style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, opacity: pressed ? 0.6 : 1 })}>
                <Icon name="time" size={24} color={colors.primary} />
                <AppText variant="title">{formatScheduleTime(s.time_of_day)}</AppText>
                <Icon name="edit" size={18} color={colors.textMuted} />
              </Pressable>
              {schedules.length > 1 ? (
                <IconButton
                  icon="delete"
                  label="Remove this time"
                  variant="danger"
                  onPress={() => setSchedules(schedules.filter((_, i) => i !== index))}
                />
              ) : null}
            </View>
            {Platform.OS === 'ios' && iosPickerIndex === index ? (
              <DateTimePicker
                value={(() => {
                  const d = new Date();
                  const { hour, minute } = parseTime(s.time_of_day);
                  d.setHours(hour, minute, 0, 0);
                  return d;
                })()}
                mode="time"
                display="spinner"
                onValueChange={(_e, date) => setTime(index, date)}
              />
            ) : null}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {WEEKDAYS.map((d) => {
                const on = s.weekdays.length === 0 || s.weekdays.includes(d.value);
                return (
                  <DayToggle
                    key={d.value}
                    label={d.short}
                    accessibilityLabel={d.label}
                    selected={on}
                    onPress={() => {
                      const current = s.weekdays.length === 0 ? WEEKDAYS.map((w) => w.value as number) : s.weekdays;
                      let next = toggle(current, d.value as number);
                      if (next.length === 0) return; // keep at least one day
                      if (next.length === 7) next = [];
                      setSchedules(schedules.map((x, i) => (i === index ? { ...x, weekdays: next } : x)));
                    }}
                  />
                );
              })}
            </View>
          </Card>
        ))}
        <Button title="Add another time" icon="add" variant="secondary" size="sm" onPress={addTime} style={{ alignSelf: 'flex-start' }} />
      </Section>

      <Section title="How long">
        <Card style={{ paddingVertical: spacing.xs, gap: 0 }}>
          <ListRow
            icon="calendar"
            title={
              endDate
                ? `Until ${dayFrom(endDate).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })}`
                : 'No end date'
            }
            detail={endDate ? 'Last day of this course. Change it any time.' : 'For a course, like antibiotics, pick the last day.'}
            onPress={pickEndDate}
          />
        </Card>
        {Platform.OS === 'ios' && iosEndPicker ? (
          <DateTimePicker
            value={dayFrom(endDate ?? firstEndDay)}
            mode="date"
            display="inline"
            minimumDate={dayFrom(firstEndDay)}
            onValueChange={(_e, date) => setEndDate(localDateString(date))}
          />
        ) : null}
        {endDate ? (
          <Button
            title="Remove end date"
            icon="close"
            variant="ghost"
            size="sm"
            onPress={() => {
              setEndDate(null);
              setIosEndPicker(false);
            }}
            style={{ alignSelf: 'flex-start' }}
          />
        ) : null}
      </Section>

      <Section title="Instructions">
        <ChipRow>
          {INSTRUCTION_OPTIONS.map((o) => (
            <Chip
              key={o.value}
              label={o.label.charAt(0).toUpperCase() + o.label.slice(1)}
              selected={instructions.includes(o.value)}
              onPress={() => setInstructions(toggle(instructions, o.value))}
            />
          ))}
        </ChipRow>
      </Section>

      <Field
        label="Pills left (optional)"
        value={pillCount}
        onChangeText={setPillCount}
        keyboardType="number-pad"
        placeholder="30"
        hint="Dosey warns you when about a week is left."
      />

      <Section title="Your own voice">
        <AppText variant="caption" muted>
          Record a personal message, like &quot;Ammi, time for your sugar tablet&quot;. It stays on this phone
          and plays when this reminder opens. Turn on &quot;My recordings first&quot; in Settings.
        </AppText>
        <VoiceRecorder
          hasRecording={Boolean(pendingVoice) || voiceSaved}
          onRecorded={(uri) => setPendingVoice(uri)}
          onPlay={() => {
            if (pendingVoice) playUri(pendingVoice);
            else if (existing) playOwnVoice(existing.id);
          }}
          onDelete={() => {
            setPendingVoice(null);
            if (existing) deleteOwnVoice(existing.id);
            setVoiceSaved(false);
          }}
        />
        <Button title="Hear the reminder" icon="speaker" variant="secondary" onPress={preview} />
      </Section>

      {!isNew ? (
        <Section title="This medicine">
          {!active ? (
            <Banner tone="info" icon="pause">
              Reminders are paused. Dosey won&apos;t ring for this medicine until you turn them back on.
            </Banner>
          ) : null}
          <Card style={{ paddingVertical: spacing.xs, gap: 0 }}>
            <ListRow
              icon="pause"
              title="Reminders on"
              detail={active ? 'Dosey rings at the times above' : 'Paused'}
              right={
                <Switch
                  value={active}
                  onValueChange={setActive}
                  accessibilityLabel="Reminders for this medicine"
                  trackColor={{ true: colors.primary, false: colors.borderStrong }}
                  thumbColor="#FFFFFF"
                />
              }
            />
          </Card>
          <Button title="Delete medicine" icon="delete" variant="danger" onPress={onDelete} />
        </Section>
      ) : null}
    </Screen>
  );
}
