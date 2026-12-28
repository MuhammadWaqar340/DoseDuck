// Unit tests for DoseDuck's pure logic. Run: see the "Unit tests" step in .github/workflows/ci.yml.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { codeError, normalizeCode } from '../src/lib/email-code.ts';

import {
  buildDayDoses,
  doseUnits,
  isAnsweringEarly,
  isCourseOver,
  localDateString,
  needsRefill,
  parseTime,
  planScheduleChanges,
  toTimeString,
} from '../src/lib/schedule.ts';
import { withPendingOps } from '../src/lib/dose-ops.ts';
import { computeStreak, dayResult, dosesForDay } from '../src/lib/streak.ts';
import { hasFullAccess, trialDaysLeft } from '../src/lib/plan.ts';
import { LANGUAGES, TONES, moodLine, reminderMessage, takenMessage } from '../src/lib/dosey.ts';

const at = (y, m, d, h = 0, min = 0) => new Date(y, m - 1, d, h, min, 0, 0);

function medicine(overrides = {}) {
  return {
    id: 'm1',
    user_id: 'u1',
    name: 'Metformin',
    strength: '500 mg',
    form: 'tablet',
    dose_amount: '1',
    instructions: [],
    notes: null,
    pill_count: null,
    refill_threshold: 7,
    color: '#F6C445',
    start_date: '2026-01-01',
    end_date: null,
    active: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    schedules: [{ id: 's1', medicine_id: 'm1', user_id: 'u1', time_of_day: '08:00:00', weekdays: [], created_at: '' }],
    ...overrides,
  };
}

const log = (scheduledFor, status, extra = {}) => ({
  id: `l-${scheduledFor.getTime()}`,
  user_id: 'u1',
  medicine_id: 'm1',
  schedule_id: 's1',
  scheduled_for: scheduledFor.toISOString(),
  status,
  skip_reason: null,
  logged_at: scheduledFor.toISOString(),
  ...extra,
});

describe('times', () => {
  it('parses and formats Postgres times', () => {
    assert.deepEqual(parseTime('08:30:00'), { hour: 8, minute: 30 });
    assert.equal(toTimeString(7, 5), '07:05:00');
  });
});

describe('buildDayDoses', () => {
  const day = at(2026, 12, 19);
  it('moves a dose from upcoming to due, late and missed', () => {
    const meds = [medicine()];
    const state = (h, m) => buildDayDoses(meds, [], day, at(2026, 12, 19, h, m))[0].state;
    assert.equal(state(7, 30), 'upcoming');
    assert.equal(state(7, 50), 'due');
    assert.equal(state(8, 10), 'due');
    assert.equal(state(8, 20), 'late');
    assert.equal(state(9, 0), 'missed');
  });
  it('uses the log when there is one', () => {
    const doses = buildDayDoses([medicine()], [log(at(2026, 12, 19, 8), 'taken')], day, at(2026, 12, 19, 12));
    assert.equal(doses[0].state, 'taken');
  });
  it('follows weekdays (1 = Sunday)', () => {
    // 19 Dec 2026 is a Saturday (7).
    const sat = medicine({ schedules: [{ ...medicine().schedules[0], weekdays: [7] }] });
    const mon = medicine({ schedules: [{ ...medicine().schedules[0], weekdays: [2] }] });
    assert.equal(buildDayDoses([sat], [], day, day).length, 1);
    assert.equal(buildDayDoses([mon], [], day, day).length, 0);
  });
  it('skips paused medicines and days outside the course', () => {
    assert.equal(buildDayDoses([medicine({ active: false })], [], day, day).length, 0);
    assert.equal(buildDayDoses([medicine({ start_date: '2026-12-20' })], [], day, day).length, 0);
    assert.equal(buildDayDoses([medicine({ end_date: '2026-12-18' })], [], day, day).length, 0);
    assert.equal(buildDayDoses([medicine({ end_date: '2026-12-19' })], [], day, day).length, 1);
  });
  it('sorts doses by time', () => {
    const m = medicine({
      schedules: [
        { ...medicine().schedules[0], id: 'b', time_of_day: '20:00:00' },
        { ...medicine().schedules[0], id: 'a', time_of_day: '08:00:00' },
      ],
    });
    assert.deepEqual(buildDayDoses([m], [], day, day).map((d) => d.schedule.id), ['a', 'b']);
  });
});

describe('isAnsweringEarly', () => {
  it('asks only when the dose is more than an hour away', () => {
    const dose = at(2026, 12, 28, 21, 0);
    assert.equal(isAnsweringEarly(dose, at(2026, 12, 28, 8, 0)), true);
    assert.equal(isAnsweringEarly(dose, at(2026, 12, 28, 19, 59)), true);
    assert.equal(isAnsweringEarly(dose, at(2026, 12, 28, 20, 0)), false);
    assert.equal(isAnsweringEarly(dose, at(2026, 12, 28, 20, 30)), false);
    assert.equal(isAnsweringEarly(dose, at(2026, 12, 28, 22, 0)), false);
  });
});

describe('courses', () => {
  it('knows when a course is over', () => {
    const now = at(2026, 12, 19, 10);
    assert.equal(isCourseOver({ end_date: null }, now), false);
    assert.equal(isCourseOver({ end_date: '2026-12-19' }, now), false);
    assert.equal(isCourseOver({ end_date: '2026-12-18' }, now), true);
    assert.equal(localDateString(now), '2026-12-19');
  });
});

describe('planScheduleChanges', () => {
  const existing = [
    { id: 'a', time_of_day: '08:00:00', weekdays: [] },
    { id: 'b', time_of_day: '20:00:00', weekdays: [] },
  ];
  it('keeps unchanged times and their rows', () => {
    const plan = planScheduleChanges(existing, [
      { time_of_day: '08:00:00', weekdays: [] },
      { time_of_day: '20:00:00', weekdays: [] },
    ]);
    assert.deepEqual(plan, { update: [], remove: [], add: [] });
  });
  it('updates days, removes dropped times and adds new ones', () => {
    const plan = planScheduleChanges(existing, [
      { time_of_day: '08:00', weekdays: [2, 4] },
      { time_of_day: '14:00:00', weekdays: [] },
    ]);
    assert.deepEqual(plan.update, [{ id: 'a', weekdays: [2, 4] }]);
    assert.deepEqual(plan.remove, ['b']);
    assert.deepEqual(plan.add, [{ time_of_day: '14:00:00', weekdays: [] }]);
  });
  it('treats the same days in another order as unchanged', () => {
    const plan = planScheduleChanges([{ id: 'a', time_of_day: '08:00:00', weekdays: [4, 2] }], [
      { time_of_day: '08:00:00', weekdays: [2, 4] },
    ]);
    assert.deepEqual(plan.update, []);
  });
  it('adds everything for a new medicine', () => {
    assert.equal(planScheduleChanges([], [{ time_of_day: '08:00:00', weekdays: [] }]).add.length, 1);
  });
});

describe('doseUnits', () => {
  it('counts whole tablets and capsules, one for anything else', () => {
    assert.equal(doseUnits({ form: 'tablet', dose_amount: '2' }), 2);
    assert.equal(doseUnits({ form: 'capsule', dose_amount: ' 3 ' }), 3);
    assert.equal(doseUnits({ form: 'tablet', dose_amount: '½' }), 1);
    assert.equal(doseUnits({ form: 'tablet', dose_amount: '0' }), 1);
    assert.equal(doseUnits({ form: 'syrup', dose_amount: '5' }), 1);
    assert.equal(doseUnits({ form: 'tablet', dose_amount: '99' }), 20);
  });
});

describe('needsRefill', () => {
  it('counts pills per dose', () => {
    assert.equal(needsRefill(medicine({ pill_count: 14, dose_amount: '1' })), false);
    assert.equal(needsRefill(medicine({ pill_count: 14, dose_amount: '2' })), true);
  });
  it('warns when about a week is left', () => {
    assert.equal(needsRefill(medicine({ pill_count: null })), false);
    assert.equal(needsRefill(medicine({ pill_count: 30 })), false);
    assert.equal(needsRefill(medicine({ pill_count: 7 })), true);
  });
});

describe('withPendingOps (offline answers)', () => {
  const t = at(2026, 12, 19, 8);
  const op = (kind, status, i = 1) => ({
    id: `op${i}`,
    kind,
    medicineId: 'm1',
    scheduleId: 's1',
    scheduledFor: t.toISOString(),
    status,
    at: new Date(t.getTime() + i * 1000).toISOString(),
  });
  it('adds a taken dose and counts the pill down once', () => {
    const { logs, medicines } = withPendingOps([], [medicine({ pill_count: 10 })], [op('log', 'taken'), op('log', 'taken', 2)], 'u1');
    assert.equal(logs.length, 1);
    assert.equal(logs[0].status, 'taken');
    assert.equal(medicines[0].pill_count, 9);
  });
  it('gives the pill back on skip or undo', () => {
    const skip = withPendingOps([], [medicine({ pill_count: 10 })], [op('log', 'taken'), op('log', 'skipped', 2)], 'u1');
    assert.equal(skip.medicines[0].pill_count, 10);
    assert.equal(skip.logs[0].status, 'skipped');
    const undo = withPendingOps([log(t, 'taken')], [medicine({ pill_count: 9 })], [op('undo', undefined)], 'u1');
    assert.equal(undo.logs.length, 0);
    assert.equal(undo.medicines[0].pill_count, 10);
  });
  it('counts down by the dose amount', () => {
    const meds = [medicine({ pill_count: 10, dose_amount: '2' })];
    const taken = withPendingOps([], meds, [op('log', 'taken')], 'u1');
    assert.equal(taken.medicines[0].pill_count, 8);
    const back = withPendingOps([], meds, [op('log', 'taken'), op('undo', undefined, 2)], 'u1');
    assert.equal(back.medicines[0].pill_count, 10);
  });
  it('leaves doses outside the range alone', () => {
    const range = { from: at(2026, 12, 20), to: at(2026, 12, 20, 23, 59) };
    const { logs } = withPendingOps([], [medicine()], [op('log', 'taken')], 'u1', range);
    assert.equal(logs.length, 0);
  });
});

describe('streaks', () => {
  const meds = [medicine({ start_date: '2026-11-01' })];
  const now = at(2026, 12, 19, 7); // before today's 8:00 dose
  const taken = (d) => log(at(2026, 12, d, 8), 'taken');
  it('counts days in a row and ignores an unfinished today', () => {
    const logs = [taken(16), taken(17), taken(18)];
    assert.equal(computeStreak(meds, logs, now).current, 3);
  });
  it('breaks on a missed day and keeps the best run', () => {
    const logs = [taken(10), taken(11), taken(12), taken(13), taken(15), taken(16), taken(17), taken(18)];
    const s = computeStreak(meds, logs, now);
    assert.equal(s.current, 4);
    assert.equal(s.best, 4);
  });
  it('counts a skip as answered', () => {
    const logs = [taken(17), log(at(2026, 12, 18, 8), 'skipped', { skip_reason: 'Felt sick' })];
    assert.equal(computeStreak(meds, logs, now).current, 2);
  });
  it('labels calendar days', () => {
    const day = at(2026, 12, 18);
    const { doses, extra } = dosesForDay(meds, [], day, now);
    assert.equal(dayResult(doses, extra, day, now), 'missed');
    const later = at(2026, 12, 25);
    const future = dosesForDay(meds, [], later, now);
    assert.equal(dayResult(future.doses, future.extra, later, now), 'open');
  });
});

describe('plan', () => {
  const now = at(2026, 12, 19, 12);
  it('gives 14 days of full access, then needs the unlock', () => {
    const fresh = { trial_started_at: at(2026, 12, 10).toISOString(), purchased_at: null };
    const old = { trial_started_at: at(2026, 11, 1).toISOString(), purchased_at: null };
    const bought = { ...old, purchased_at: at(2026, 11, 20).toISOString() };
    assert.equal(hasFullAccess(fresh, now), true);
    assert.equal(trialDaysLeft(fresh, now), 5);
    assert.equal(hasFullAccess(old, now), false);
    assert.equal(trialDaysLeft(old, now), 0);
    assert.equal(hasFullAccess(bought, now), true);
    assert.equal(hasFullAccess(null, now), true);
  });
});

describe("Dosey's words", () => {
  const med = { name: 'Metformin', strength: '500 mg', dose_amount: '1', form: 'tablet', instructions: ['with_food'] };
  const bad = /undefined|null|NaN|\$\{|your your|  /i;
  for (const { value: language } of LANGUAGES) {
    for (const { value: tone } of TONES) {
      it(`reads well in ${language}, ${tone}`, () => {
        for (const stage of ['due', 'late']) {
          for (const userName of ['Ayesha', null, '  ']) {
            for (let seed = 0; seed < 6; seed++) {
              const line = reminderMessage({ medicine: med, time: '8:00 AM', tone, language, duckName: 'Dosey', userName, stage, seed });
              assert.ok(line.length > 10, line);
              assert.doesNotMatch(line, bad, line);
            }
          }
        }
        for (let seed = 0; seed < 6; seed++) {
          const thanks = takenMessage({ tone, language, duckName: 'Dosey', userName: 'Ayesha', seed });
          assert.ok(thanks.length > 5, thanks);
          assert.doesNotMatch(thanks, bad, thanks);
        }
      });
    }
  }
  it('names the medicine in English reminders', () => {
    const line = reminderMessage({ medicine: med, time: '8:00 AM', tone: 'calm', language: 'en', duckName: 'Dosey', seed: 1 });
    assert.match(line, /Metformin/);
  });
  it('has a mood line for every mood and tone', () => {
    for (const mood of ['happy', 'reminding', 'worried', 'sleepy', 'proud', 'concerned']) {
      for (const { value: tone } of TONES) assert.ok(moodLine(mood, tone, 'Dosey', 'Ayesha').length > 5);
    }
  });
});


describe('email code', () => {
  it('keeps only digits', () => {
    assert.equal(normalizeCode(' 482 913 '), '482913');
    assert.equal(normalizeCode('482-913'), '482913');
  });
  it('accepts 6 to 10 digits', () => {
    assert.equal(codeError('482913'), null);
    assert.equal(codeError('1234567890'), null);
    assert.ok(codeError(''));
    assert.ok(codeError('12345'));
    assert.ok(codeError('12345678901'));
  });
});
