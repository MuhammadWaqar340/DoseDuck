// DEMO BUILD ONLY. The Play demo workflow copies this file over src/lib/supabase.ts in a
// throwaway build, so the app runs on an emulator with one fictional person's medicines and
// never talks to the real Supabase project. Nothing here is ever merged into main.
import 'react-native-url-polyfill/auto';

export const supabaseUrl = 'https://demo.doseduck.invalid';
export const supabaseKey = 'demo';

type Row = Record<string, any>;
const ME = '00000000-0000-4000-8000-000000000001';
const DAD = '00000000-0000-4000-8000-000000000002';
const MAYA = '00000000-0000-4000-8000-000000000003';
const ALEX = '00000000-0000-4000-8000-000000000004';

const DAY = 86_400_000;
const now = new Date();
const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
const iso = (d: Date) => d.toISOString();
const dayStr = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysAgo = (n: number) => new Date(startToday.getTime() - n * DAY);
let seq = 1;
const uid = () => `00000000-0000-4000-9000-${String(seq++).padStart(12, '0')}`;

// The app numbers weekdays 1 (Sunday) to 7 (Saturday).
const ALL = [1, 2, 3, 4, 5, 6, 7];

type MedSpec = {
  user: string;
  name: string;
  strength: string | null;
  form: string;
  dose: string;
  instructions: string[];
  notes?: string | null;
  pills: number | null;
  threshold?: number;
  color: string;
  times: { t: string; days?: number[] }[];
  startDaysAgo: number;
};

const MEDS: MedSpec[] = [
  { user: ME, name: 'Metformin', strength: '500 mg', form: 'tablet', dose: '1', instructions: ['with_food'], pills: 46, color: '#3B82F6', times: [{ t: '08:00:00' }, { t: '20:00:00' }], startDaysAgo: 120 },
  { user: ME, name: 'Vitamin D3', strength: '1000 IU', form: 'capsule', dose: '1', instructions: ['after_food'], pills: 52, color: '#F5B312', times: [{ t: '08:30:00' }], startDaysAgo: 90 },
  { user: ME, name: 'Amlodipine', strength: '5 mg', form: 'tablet', dose: '1', instructions: [], pills: 5, threshold: 7, color: '#E5527A', times: [{ t: '13:00:00' }], startDaysAgo: 75 },
  { user: ME, name: 'Atorvastatin', strength: '20 mg', form: 'tablet', dose: '1', instructions: [], pills: 24, color: '#8B5CF6', times: [{ t: '21:30:00' }], startDaysAgo: 60 },
  { user: ME, name: 'Eye drops', strength: null, form: 'drops', dose: '1', instructions: [], notes: 'One drop in each eye', pills: null, color: '#14A3A3', times: [{ t: '18:00:00', days: [2, 4, 6] }], startDaysAgo: 40 },
  // Dad's medicines, for the family view (full sharing).
  { user: DAD, name: 'Lisinopril', strength: '10 mg', form: 'tablet', dose: '1', instructions: [], pills: 40, color: '#FF8A3D', times: [{ t: '09:00:00' }], startDaysAgo: 100 },
  { user: DAD, name: 'Aspirin', strength: '75 mg', form: 'tablet', dose: '1', instructions: ['after_food'], pills: 60, color: '#22A559', times: [{ t: '09:00:00' }], startDaysAgo: 100 },
  { user: DAD, name: 'Inhaler', strength: null, form: 'inhaler', dose: '2', instructions: [], pills: null, color: '#3B82F6', times: [{ t: '08:00:00' }, { t: '20:00:00' }], startDaysAgo: 100 },
];

const tables: Record<string, Row[]> = {
  profiles: [
    {
      id: ME, display_name: 'Sam', duck_name: 'Dosey', tone: 'cheerful', language: 'en', voice_mode: 'dosey',
      snooze_minutes: 10, caregiver_alert_minutes: 30, time_zone: null,
      trial_started_at: iso(daysAgo(130)), purchased_at: iso(daysAgo(120)),
      created_at: iso(daysAgo(130)), updated_at: iso(daysAgo(1)),
    },
  ],
  medicines: [],
  schedules: [],
  dose_logs: [],
  flock_links: [],
  missed_dose_alerts: [],
};

for (const m of MEDS) {
  const id = uid();
  const created = daysAgo(m.startDaysAgo);
  tables.medicines.push({
    id, user_id: m.user, name: m.name, strength: m.strength, form: m.form, dose_amount: m.dose,
    instructions: m.instructions, notes: m.notes ?? null, pill_count: m.pills, refill_threshold: m.threshold ?? 7,
    color: m.color, start_date: dayStr(created), end_date: null, active: true,
    created_at: iso(new Date(created.getTime() + tables.medicines.length * 1000)), updated_at: iso(created),
  });
  for (const t of m.times) {
    tables.schedules.push({ id: uid(), medicine_id: id, user_id: m.user, time_of_day: t.t, weekdays: t.days ?? ALL, created_at: iso(created) });
  }
}

// Dose history: nearly every dose taken. A few answered late or skipped long ago keep it real;
// the last 34 days are all answered, so the streak reads 34.
const SKIPS = new Set(['19:Vitamin D3', '47:Atorvastatin']);
const MISSES = new Set(['35:Amlodipine', '58:Metformin']);
for (const sched of tables.schedules) {
  const med = tables.medicines.find((m) => m.id === sched.medicine_id)!;
  const [h, mi] = sched.time_of_day.split(':').map(Number);
  const startDays = Math.round((startToday.getTime() - new Date(med.created_at).getTime()) / DAY);
  for (let d = Math.min(startDays, 95); d >= 0; d--) {
    const day = daysAgo(d);
    if (!sched.weekdays.includes(day.getDay() + 1)) continue;
    const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, mi);
    if (at.getTime() > now.getTime() - 20 * 60_000) continue; // today's later doses stay open
    const key = `${d}:${med.name}`;
    if (MISSES.has(key) && med.user_id === ME) continue;
    const status = SKIPS.has(key) && med.user_id === ME ? 'skipped' : 'taken';
    const wobble = ((d * 7 + h) % 9) - 3; // minutes early or late
    tables.dose_logs.push({
      id: uid(), user_id: med.user_id, medicine_id: med.id, schedule_id: sched.id, scheduled_for: iso(at), status,
      skip_reason: status === 'skipped' ? 'Ran out' : null, logged_at: iso(new Date(at.getTime() + wobble * 60_000)),
    });
  }
}

const flock: Row[] = [
  { link_id: uid(), role: 'patient', other_user_id: MAYA, other_name: 'Maya', share: 'full', alerts_enabled: true, nickname: null, invite_code: null, invite_expires_at: null, accepted_at: iso(daysAgo(80)), created_at: iso(daysAgo(80)), other_has_push: true, alert_minutes: 30 },
  { link_id: uid(), role: 'patient', other_user_id: ALEX, other_name: 'Alex', share: 'missed_only', alerts_enabled: true, nickname: null, invite_code: null, invite_expires_at: null, accepted_at: iso(daysAgo(30)), created_at: iso(daysAgo(30)), other_has_push: true, alert_minutes: 30 },
  { link_id: uid(), role: 'caregiver', other_user_id: DAD, other_name: 'Daniel', share: 'full', alerts_enabled: true, nickname: 'Dad', invite_code: null, invite_expires_at: null, accepted_at: iso(daysAgo(100)), created_at: iso(daysAgo(100)), other_has_push: true, alert_minutes: 30 },
];

// ---------------------------------------------------------------------------
// A tiny in-memory stand-in for the parts of supabase-js the app uses.
// ---------------------------------------------------------------------------

type Filter = (r: Row) => boolean;
const ok = (data: any, status = 200) => ({ data, error: null, status, statusText: 'OK', count: null });

class Query implements PromiseLike<any> {
  private filters: Filter[] = [];
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private payload: any = null;
  private join = false;
  private orderBy: { col: string; asc: boolean } | null = null;
  private mode: 'many' | 'single' | 'maybe' = 'many';
  constructor(private table: string) {}
  select(cols = '*') {
    if (this.op === 'select') this.join = cols.includes('schedules(');
    return this;
  }
  insert(v: any) { this.op = 'insert'; this.payload = v; return this; }
  update(v: any) { this.op = 'update'; this.payload = v; return this; }
  delete() { this.op = 'delete'; return this; }
  upsert(v: any) { return this.insert(v); }
  eq(c: string, v: any) { this.filters.push((r) => r[c] === v); return this; }
  neq(c: string, v: any) { this.filters.push((r) => r[c] !== v); return this; }
  in(c: string, v: any[]) { this.filters.push((r) => v.includes(r[c])); return this; }
  gte(c: string, v: any) { this.filters.push((r) => r[c] >= v); return this; }
  lte(c: string, v: any) { this.filters.push((r) => r[c] <= v); return this; }
  gt(c: string, v: any) { this.filters.push((r) => r[c] > v); return this; }
  lt(c: string, v: any) { this.filters.push((r) => r[c] < v); return this; }
  is(c: string, v: any) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
  order(col: string, o?: { ascending?: boolean }) { this.orderBy = { col, asc: o?.ascending !== false }; return this; }
  limit() { return this; }
  single() { this.mode = 'single'; return this; }
  maybeSingle() { this.mode = 'maybe'; return this; }
  private rows() { return (tables[this.table] ??= []); }
  private shape(r: Row) {
    if (this.join && this.table === 'medicines') {
      return { ...r, schedules: tables.schedules.filter((s) => s.medicine_id === r.id).map((s) => ({ ...s })) };
    }
    return { ...r };
  }
  private run() {
    const rows = this.rows();
    const match = (r: Row) => this.filters.every((f) => f(r));
    let out: Row[];
    if (this.op === 'insert') {
      const list = (Array.isArray(this.payload) ? this.payload : [this.payload]).map((v: Row) => ({
        id: uid(), user_id: ME, created_at: iso(new Date()), updated_at: iso(new Date()), ...v,
      }));
      rows.push(...list);
      out = list;
    } else if (this.op === 'update') {
      out = rows.filter(match);
      out.forEach((r) => Object.assign(r, this.payload, { updated_at: iso(new Date()) }));
    } else if (this.op === 'delete') {
      out = rows.filter(match);
      tables[this.table] = rows.filter((r) => !match(r));
    } else {
      out = rows.filter(match);
    }
    if (this.orderBy) {
      const { col, asc } = this.orderBy;
      out = [...out].sort((a, b) => (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0) * (asc ? 1 : -1));
    }
    const shaped = out.map((r) => this.shape(r));
    if (this.mode === 'single') return ok(shaped[0] ?? null);
    if (this.mode === 'maybe') return ok(shaped[0] ?? null);
    return ok(shaped);
  }
  then<A = any, B = never>(res?: ((v: any) => A | PromiseLike<A>) | null, rej?: ((e: any) => B | PromiseLike<B>) | null) {
    return Promise.resolve()
      .then(() => new Promise((r) => setTimeout(r, 60)))
      .then(() => this.run())
      .then(res, rej);
  }
}

function logDose(a: Row) {
  const logs = tables.dose_logs;
  const med = tables.medicines.find((m) => m.id === a.p_medicine_id);
  let row = logs.find((l) => l.medicine_id === a.p_medicine_id && l.scheduled_for === a.p_scheduled_for);
  if (!row) {
    row = { id: uid(), user_id: ME, medicine_id: a.p_medicine_id, scheduled_for: a.p_scheduled_for };
    logs.push(row);
  }
  if (med && med.pill_count != null && a.p_status === 'taken' && row.status !== 'taken') med.pill_count -= Number(med.dose_amount) || 1;
  Object.assign(row, { schedule_id: a.p_schedule_id ?? row.schedule_id ?? null, status: a.p_status, skip_reason: a.p_skip_reason ?? null, logged_at: iso(new Date()) });
  return { ...row };
}

const RPC: Record<string, (a: Row) => any> = {
  my_flock: () => flock.map((f) => ({ ...f })),
  log_dose: logDose,
  create_flock_invite: () => ({ invite_code: 'DUCK42' }),
  join_flock: () => 'joined',
  set_flock_share: () => null,
  set_flock_caregiver_prefs: () => null,
  register_device_key: () => 'demo-device-key',
  revoke_device_key: () => null,
  report_missed_dose: () => null,
  register_push_token: () => null,
  unregister_push_token: () => null,
  delete_my_account: () => null,
};

const session = {
  access_token: 'demo', refresh_token: 'demo', token_type: 'bearer', expires_in: 3600 * 24 * 365,
  expires_at: Math.floor(Date.now() / 1000) + 3600 * 24 * 365,
  user: { id: ME, email: 'sam@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: iso(daysAgo(130)) },
};

const noop = () => {};
export const supabase: any = {
  from: (t: string) => new Query(t),
  rpc: async (name: string, args: Row = {}) => {
    await new Promise((r) => setTimeout(r, 60));
    const fn = RPC[name];
    return fn ? ok(fn(args)) : ok(null);
  },
  functions: { invoke: async () => ({ data: { status: 'ok' }, error: null }) },
  auth: {
    getSession: async () => ({ data: { session }, error: null }),
    getUser: async () => ({ data: { user: session.user }, error: null }),
    onAuthStateChange: (cb: (e: string, s: any) => void) => {
      setTimeout(() => cb('INITIAL_SESSION', session), 0);
      return { data: { subscription: { unsubscribe: noop } } };
    },
    startAutoRefresh: noop,
    stopAutoRefresh: noop,
    signOut: async () => ({ error: null }),
    signInWithPassword: async () => ({ data: { session }, error: null }),
    signUp: async () => ({ data: { session }, error: null }),
    resetPasswordForEmail: async () => ({ error: null }),
    exchangeCodeForSession: async () => ({ data: { session }, error: null }),
    updateUser: async () => ({ data: { user: session.user }, error: null }),
  },
};
