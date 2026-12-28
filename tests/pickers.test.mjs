// The arithmetic behind DoseDuck's own time and date pickers (src/lib/pickers.ts).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  addMonths,
  dateKey,
  daysInMonth,
  from12Hour,
  monthGrid,
  parseDateKey,
  to12Hour,
  wrapIndex,
} from '../src/lib/pickers.ts';

describe('12-hour clock', () => {
  it('turns every hour into 12-hour and back', () => {
    for (let h = 0; h < 24; h++) {
      const { hour12, pm } = to12Hour(h);
      assert.ok(hour12 >= 1 && hour12 <= 12);
      assert.equal(from12Hour(hour12, pm), h);
    }
  });
  it('handles midnight and noon', () => {
    assert.deepEqual(to12Hour(0), { hour12: 12, pm: false });
    assert.deepEqual(to12Hour(12), { hour12: 12, pm: true });
    assert.equal(from12Hour(12, false), 0);
    assert.equal(from12Hour(12, true), 12);
  });
});

describe('dates', () => {
  it('round-trips a date key', () => {
    assert.equal(dateKey(2027, 1, 9), '2027-01-09');
    assert.deepEqual(parseDateKey('2027-01-09'), { year: 2027, month: 1, day: 9 });
  });
  it('moves across years', () => {
    assert.deepEqual(addMonths(2026, 12, 1), { year: 2027, month: 1 });
    assert.deepEqual(addMonths(2027, 1, -1), { year: 2026, month: 12 });
    assert.deepEqual(addMonths(2026, 3, -15), { year: 2024, month: 12 });
  });
  it('knows leap years', () => {
    assert.equal(daysInMonth(2028, 2), 29);
    assert.equal(daysInMonth(2027, 2), 28);
  });
  it('lays a month out in Sunday-first weeks', () => {
    // 1 December 2026 is a Tuesday.
    const weeks = monthGrid(2026, 12);
    assert.deepEqual(weeks[0], [null, null, 1, 2, 3, 4, 5]);
    assert.ok(weeks.every((w) => w.length === 7));
    assert.equal(weeks.flat().filter((d) => d !== null).length, 31);
    assert.equal(weeks.at(-1).filter((d) => d !== null).at(-1), 31);
  });
  it('compares keys in date order as text', () => {
    assert.ok(dateKey(2026, 12, 31) < dateKey(2027, 1, 1));
    assert.ok(dateKey(2027, 1, 9) < dateKey(2027, 1, 10));
  });
});

describe('wrapIndex', () => {
  it('comes round past either end', () => {
    assert.equal(wrapIndex(60, 60), 0);
    assert.equal(wrapIndex(-1, 60), 59);
    assert.equal(wrapIndex(5, 12), 5);
  });
});
