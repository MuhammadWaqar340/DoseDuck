import { Banner, Button } from '@/components/ui';
import { useData } from '@/providers/data-provider';

/** "Saved 3:40 PM" today, "saved Mon 16 Dec, 3:40 PM" before. */
export function savedLabel(savedAt: number): string {
  const at = new Date(savedAt);
  const time = at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (at.toDateString() === new Date().toDateString()) return time;
  return `${at.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}, ${time}`;
}

const answers = (n: number) => (n === 1 ? '1 dose answer' : `${n} dose answers`);

/**
 * Tells the user when the screen shows saved data (offline), how many answers are waiting
 * to sync, and when Supabase refused one for good. Online, answers sync within seconds,
 * so nothing is shown for them.
 */
export function OfflineBanner() {
  const { isOffline, savedAt, pendingCount, syncProblem, dismissSyncProblem, refresh } = useData();

  if (syncProblem) {
    return (
      <Banner
        tone="danger"
        icon="warning"
        action={<Button title="OK" size="sm" variant="secondary" onPress={dismissSyncProblem} />}>
        {syncProblem}
      </Banner>
    );
  }

  if (isOffline) {
    const saved = savedAt ? `Showing what was saved at ${savedLabel(savedAt)}. ` : '';
    const waiting =
      pendingCount > 0
        ? `${answers(pendingCount)} will sync when you’re back online.`
        : 'Doses you mark are kept on this phone and sync when you’re back online.';
    return (
      <Banner
        tone="warning"
        icon="offline"
        title="You’re offline"
        action={<Button title="Try again" size="sm" variant="secondary" onPress={refresh} />}>
        {saved + waiting}
      </Banner>
    );
  }

  return null;
}
