import type { Profile } from '@/lib/database.types';

/** Days of free full access from sign-up. Matches private.has_full_access in the database. */
export const TRIAL_DAYS = 14;

/** The Google Play product for the one-time unlock (created in Play Console). */
export const LIFETIME_SKU = 'doseduck_lifetime';

type PlanFields = Pick<Profile, 'trial_started_at' | 'purchased_at'>;

export function trialEndsAt(profile: PlanFields): Date {
  return new Date(new Date(profile.trial_started_at).getTime() + TRIAL_DAYS * 86_400_000);
}

export function isPurchased(profile: PlanFields | null | undefined): boolean {
  return Boolean(profile?.purchased_at);
}

/**
 * Bought, or still in the free trial. Without it, reminders keep working as ordinary
 * notifications; the full-screen alarm, Dosey's voice and family alerts pause.
 * A missing profile counts as full access so nothing switches off while loading.
 */
export function hasFullAccess(profile: PlanFields | null | undefined, now = new Date()): boolean {
  if (!profile) return true;
  return isPurchased(profile) || trialEndsAt(profile) > now;
}

/** Whole days left in the trial, 0 once it has ended. */
export function trialDaysLeft(profile: PlanFields, now = new Date()): number {
  const ms = trialEndsAt(profile).getTime() - now.getTime();
  return ms <= 0 ? 0 : Math.ceil(ms / 86_400_000);
}

/** "1 January", in the phone's language. */
export function formatTrialEnd(profile: PlanFields): string {
  return trialEndsAt(profile).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
}
