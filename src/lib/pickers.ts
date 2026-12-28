/**
 * The arithmetic behind DoseDuck's own time and date pickers
 * (src/components/ui/pickers.tsx). Pure TypeScript, so it is unit tested.
 */

/**
 * True when times read as 24-hour ("13:00") rather than "1:00 PM". Decided the same
 * way as every time label in the app (toLocaleTimeString), so the picker and the
 * labels always agree.
 */
export function uses24HourClock(): boolean {
  const d = new Date(2000, 0, 1, 13, 0, 0);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).includes('13');
}

/** 0-23 to the 12-hour clock: 0 -> 12 AM, 13 -> 1 PM. */
export function to12Hour(hour: number): { hour12: number; pm: boolean } {
  return { hour12: hour % 12 === 0 ? 12 : hour % 12, pm: hour >= 12 };
}

/** Back to 0-23: 12 AM -> 0, 12 PM -> 12, 1 PM -> 13. */
export function from12Hour(hour12: number, pm: boolean): number {
  return (hour12 % 12) + (pm ? 12 : 0);
}

/** "2026-12-24" from parts, months counted from 1. */
export function dateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** "2026-12-24" to its parts, months counted from 1. */
export function parseDateKey(key: string): { year: number; month: number; day: number } {
  const [year, month, day] = key.split('-').map(Number);
  return { year, month, day };
}

/** Moves a month (counted from 1) by `delta` months, across years. */
export function addMonths(year: number, month: number, delta: number): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/**
 * The days of a month laid out in weeks that start on Sunday (the order the app's
 * weekday toggles use). Blank cells before the 1st and after the last day are null.
 */
export function monthGrid(year: number, month: number): (number | null)[][] {
  const firstWeekday = new Date(year, month - 1, 1).getDay(); // 0 = Sunday
  const total = daysInMonth(year, month);
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: total }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Wraps a value into 0..count-1, so a wheel stepped past the end comes round again. */
export function wrapIndex(index: number, count: number): number {
  return ((index % count) + count) % count;
}
