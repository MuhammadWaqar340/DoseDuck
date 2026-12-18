import { router } from 'expo-router';
import { Pressable, RefreshControl, View } from 'react-native';

import { Screen } from '@/components/screen';
import { AppText, Button, Card } from '@/components/ui';
import { FORMS, medicineLabel } from '@/lib/dosey';
import { describeWeekdays, formatScheduleTime, needsRefill } from '@/lib/schedule';
import { useTheme } from '@/lib/use-theme';
import { useData } from '@/providers/data-provider';

export default function Medicines() {
  const theme = useTheme();
  const { medicines, isLoading, refresh } = useData();

  return (
    <Screen refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refresh} />}>
      <AppText variant="title">Medicines</AppText>
      <Button title="Add a medicine" icon="➕" onPress={() => router.push('/medicine/new')} />
      {medicines.length === 0 && !isLoading ? (
        <AppText muted>No medicines yet.</AppText>
      ) : null}
      {medicines.map((m) => {
        const form = FORMS.find((f) => f.value === m.form);
        return (
          <Pressable key={m.id} onPress={() => router.push(`/medicine/${m.id}`)}>
            <Card style={{ opacity: m.active ? 1 : 0.6, borderLeftWidth: 6, borderLeftColor: m.color }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <AppText variant="heading">
                  {form?.emoji} {medicineLabel(m)}
                </AppText>
                {!m.active ? <AppText muted>Paused</AppText> : null}
              </View>
              <AppText muted>
                {m.schedules.length === 0
                  ? 'No reminder times'
                  : m.schedules
                      .map((s) => `${formatScheduleTime(s.time_of_day)} (${describeWeekdays(s.weekdays)})`)
                      .join(' · ')}
              </AppText>
              {m.pill_count != null ? (
                <AppText variant="small" style={{ color: needsRefill(m) ? theme.danger : theme.textSecondary }}>
                  {m.pill_count} left{needsRefill(m) ? ' · refill soon' : ''}
                </AppText>
              ) : null}
            </Card>
          </Pressable>
        );
      })}
    </Screen>
  );
}
