import { router } from 'expo-router';
import { Pressable, RefreshControl, View } from 'react-native';

import { OfflineBanner } from '@/components/offline-banner';
import { Screen } from '@/components/screen';
import { AppText, Button, Card, DoseyLoader, Icon, IconButton, StatusPill } from '@/components/ui';
import { FORMS, medicineLabel } from '@/lib/dosey';
import { describeWeekdays, formatScheduleTime, isCourseOver, needsRefill } from '@/lib/schedule';
import { useData } from '@/providers/data-provider';
import { radius, spacing, useTheme } from '@/theme';

export default function Medicines() {
  const { colors } = useTheme();
  const { medicines, isLoading, refresh } = useData();

  return (
    <Screen refreshControl={<RefreshControl refreshing={isLoading && medicines.length > 0} onRefresh={refresh} colors={[colors.primary]} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <AppText variant="title" accessibilityRole="header">
          Medicines
        </AppText>
        {medicines.length > 0 ? (
          <IconButton icon="add" label="Add a medicine" variant="primary" onPress={() => router.push('/medicine/new')} />
        ) : null}
      </View>

      <OfflineBanner />

{isLoading && medicines.length === 0 ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <DoseyLoader variant="inline" label="Loading your medicines" />
          <AppText variant="label" style={{ flex: 1 }}>
            Loading your medicines
          </AppText>
        </Card>
      ) : null}

      {medicines.length === 0 && !isLoading ? (
        <Card style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
          <AppText variant="headline" center>
            No medicines yet
          </AppText>
          <AppText muted center>
            Add one and Dosey will remind you when it&apos;s time.
          </AppText>
          <Button
            title="Add a medicine"
            icon="add"
            size="lg"
            style={{ alignSelf: 'stretch' }}
            onPress={() => router.push('/medicine/new')}
          />
        </Card>
      ) : null}

      {medicines.map((m) => {
        const form = FORMS.find((f) => f.value === m.form);
        const low = needsRefill(m);
        const ended = isCourseOver(m);
        const sameDays = new Set(m.schedules.map((s) => describeWeekdays(s.weekdays))).size <= 1;
        const course = m.end_date && !ended
          ? ` · until ${new Date(`${m.end_date}T00:00:00`).toLocaleDateString([], { day: 'numeric', month: 'short' })}`
          : '';
        const times =
          m.schedules.length === 0
            ? 'No reminder times'
            : sameDays
              ? m.schedules.map((s) => formatScheduleTime(s.time_of_day)).join(' · ') +
                ` · ${describeWeekdays(m.schedules[0].weekdays).toLowerCase()}${course}`
              : m.schedules
                  .map((s) => `${formatScheduleTime(s.time_of_day)} ${describeWeekdays(s.weekdays).toLowerCase()}`)
                  .join(' · ') + course;
        return (
          <Pressable
            key={m.id}
            accessibilityRole="button"
            accessibilityLabel={`${medicineLabel(m)}. ${times}.${m.active ? '' : ' Paused.'}${ended ? ' Course ended.' : ''}${low ? ` Running low, ${m.pill_count} left.` : ''}`}
            onPress={() => router.push(`/medicine/${m.id}`)}
            style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
            <Card
              style={{
                padding: spacing.md,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                opacity: m.active && !ended ? 1 : 0.7,
              }}>
              <View
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: radius.md,
                  backgroundColor: `${m.color}22`,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Icon name={form?.icon ?? 'otherForm'} size={25} color={m.color} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="subtitle">{medicineLabel(m)}</AppText>
                <AppText variant="caption" muted>
                  {times}
                </AppText>
              </View>
              {!m.active ? (
                <StatusPill tone="upcoming" label="Paused" />
              ) : ended ? (
                <StatusPill tone="skipped" label="Ended" />
              ) : low ? (
                <StatusPill tone="late" label={`${m.pill_count} left`} />
              ) : null}
              <Icon name="chevron" size={22} color={colors.textMuted} />
            </Card>
          </Pressable>
        );
      })}
    </Screen>
  );
}
