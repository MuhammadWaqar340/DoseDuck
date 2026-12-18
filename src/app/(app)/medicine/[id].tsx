import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Platform, Pressable, View } from 'react-native';

import { Screen } from '@/components/screen';
import { AppText, Button, Card, Chip, ErrorText, Field, Section } from '@/components/ui';
import { VoiceRecorder } from '@/components/voice-recorder';
import { deleteMedicine, saveMedicine, type ScheduleDraft } from '@/lib/api';
import type { MedicineForm } from '@/lib/database.types';
import { FORMS, INSTRUCTION_OPTIONS, reminderMessage } from '@/lib/dosey';
import { formatScheduleTime, parseTime, toTimeString, WEEKDAYS } from '@/lib/schedule';
import { useTheme } from '@/lib/use-theme';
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

const COLORS = ['#F6C445', '#F28C28', '#E76F8A', '#8C6FE7', '#5DB7DE', '#4CC27F'];

export default function MedicineEditor() {
  const theme = useTheme();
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
  const [color, setColor] = useState(existing?.color ?? COLORS[0]);
  const [active, setActive] = useState(existing?.active ?? true);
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
        medicine: { name: name || 'your medicine', strength, dose_amount: doseAmount, instructions },
        time: firstTime,
        tone: profile.tone,
        language: profile.language,
        duckName: profile.duck_name,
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
        },
        schedules,
      );
      if (pendingVoice) saveRecording(pendingVoice, saved.id);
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
    Alert.alert('Delete medicine?', `${existing.name} and its history will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteMedicine(existing.id);
          deleteOwnVoice(existing.id);
          await refresh();
          router.back();
        },
      },
    ]);
  }

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: isNew ? 'Add medicine' : 'Edit medicine' }} />

      <Field label="Medicine name" value={name} onChangeText={setName} placeholder="Metformin" autoFocus={isNew} />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Field label="Strength" value={strength} onChangeText={setStrength} placeholder="500 mg" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Dose" value={doseAmount} onChangeText={setDoseAmount} placeholder="1" />
        </View>
      </View>

      <Section title="Form">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {FORMS.map((f) => (
            <Chip key={f.value} label={`${f.emoji} ${f.label}`} selected={form === f.value} onPress={() => setForm(f.value)} />
          ))}
        </View>
      </Section>

      <Section title="Reminder times">
        {schedules.map((s, index) => (
          <Card key={index}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Pressable onPress={() => pickTime(index)} accessibilityRole="button">
                <AppText variant="title">⏰ {formatScheduleTime(s.time_of_day)}</AppText>
              </Pressable>
              {schedules.length > 1 ? (
                <Button
                  title="Remove"
                  variant="ghost"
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
                  <Pressable
                    key={d.value}
                    accessibilityLabel={d.label}
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      const current = s.weekdays.length === 0 ? WEEKDAYS.map((w) => w.value as number) : s.weekdays;
                      let next = toggle(current, d.value as number);
                      if (next.length === 0) return; // keep at least one day
                      if (next.length === 7) next = [];
                      setSchedules(schedules.map((x, i) => (i === index ? { ...x, weekdays: next } : x)));
                    }}
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: on ? theme.primary : theme.muted,
                    }}>
                    <AppText style={{ fontWeight: '700', color: on ? theme.primaryText : theme.textSecondary }}>
                      {d.short}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </Card>
        ))}
        <Button title="Add another time" icon="➕" variant="secondary" onPress={addTime} />
      </Section>

      <Section title="Instructions">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {INSTRUCTION_OPTIONS.map((o) => (
            <Chip
              key={o.value}
              label={o.label}
              selected={instructions.includes(o.value)}
              onPress={() => setInstructions(toggle(instructions, o.value))}
            />
          ))}
        </View>
      </Section>

      <Field
        label="Pills left (optional)"
        value={pillCount}
        onChangeText={setPillCount}
        keyboardType="number-pad"
        placeholder="30"
        hint="Dosey warns you when about a week is left."
      />

      <Section title="Colour">
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {COLORS.map((c) => (
            <Pressable
              key={c}
              accessibilityLabel={`Colour ${c}`}
              onPress={() => setColor(c)}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: c,
                borderWidth: color === c ? 3 : 0,
                borderColor: theme.text,
              }}
            />
          ))}
        </View>
      </Section>

      <Section title="Your own voice">
        <AppText muted variant="small">
          Record a personal message, like &quot;Ammi, time for your sugar tablet&quot;. It stays on this
          phone and plays when this reminder opens. Turn on &quot;My recordings first&quot; in Settings.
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
      </Section>

      <Button title="Hear the reminder" icon="🔊" variant="secondary" onPress={preview} />

      {!isNew ? (
        <Chip
          label={active ? '⏸ Pause reminders for this medicine' : '▶️ Resume reminders'}
          selected={!active}
          onPress={() => setActive(!active)}
        />
      ) : null}

      <ErrorText message={error} />
      <Button title={isNew ? 'Save medicine' : 'Save changes'} onPress={onSave} loading={saving} big />
      {!isNew ? <Button title="Delete medicine" variant="ghost" onPress={onDelete} /> : null}
    </Screen>
  );
}
