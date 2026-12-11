/*
 * SleepLedger — model layer
 * Pure functions, no DOM. Times are minutes after local midnight.
 *
 * The three models here are deliberately small and inspectable:
 *   1. Ledger      — sleep debt as double-entry bookkeeping (partial repayment)
 *   2. Alertness   — simplified Borbely two-process model (Process S + Process C)
 *   3. Caffeine    — one-compartment first-order elimination (t1/2 = 5 h)
 *
 * They are teaching-grade approximations, not clinical instruments.
 */

export const DEFAULT_NEED_MIN = 510; // 8 h 30 min, adolescent midpoint
export const DAY = 1440;

/* ---------- time helpers ---------- */

export function parseTime(str) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(str || "").trim());
  if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}

export function toTime(min) {
  const m = ((Math.round(min) % DAY) + DAY) % DAY;
  return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
}

/** Signed duration as "+7h 20m" / "−1h 05m" (true minus sign for the type). */
export function fmtDur(min, { sign = true } = {}) {
  const neg = min < 0;
  const a = Math.abs(Math.round(min));
  const h = Math.floor(a / 60), m = a % 60;
  const body = `${h}h ${String(m).padStart(2, "0")}m`;
  if (!sign) return body;
  return (neg ? "\u2212" : "+") + body;
}

/** Compact clock duration "7:45". */
export function fmtClock(min) {
  const neg = min < 0;
  const a = Math.abs(Math.round(min));
  return (neg ? "\u2212" : "") + Math.floor(a / 60) + ":" + String(a % 60).padStart(2, "0");
}

/** Minutes asleep between a bedtime and a wake time; handles the midnight wrap. */
export function sleepMinutes(bedMin, wakeMin) {
  let d = wakeMin - bedMin;
  if (d === 0) return 0;
  if (d < 0) d += DAY;
  // 20 h+ "nights" are almost always a reversed entry; treat the short side.
  if (d > 20 * 60) d = DAY - d;
  return d;
}

/** Shortest circular distance between two clock times, in minutes (0..720). */
export function circularGap(a, b) {
  let d = Math.abs(((a - b) % DAY + DAY) % DAY);
  return Math.min(d, DAY - d);
}

export function median(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/* ---------- 1. ledger ---------- */

/**
 * entries: [{date:'2026-12-05', bed: 90, wake: 400}]  (bed/wake in minutes)
 * Returns rows with sleep, change, debtAfter and interest applied.
 *
 * Rules:
 *  - A night under the need withdraws the full shortfall.
 *  - A night over the need repays only HALF the surplus (recovery sleep is
 *    not one-for-one; cf. Kitamura et al. 2016 on recovery sleep).
 *  - A bedtime that drifts more than 90 min from the recent median bedtime
 *    accrues "interest" (social jetlag), 15 min per extra hour, capped 60.
 */
export function buildLedger(entries, needMin = DEFAULT_NEED_MIN) {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  // Bedtimes sit on both sides of midnight, so the median is taken on a
  // clock that starts at noon: 23:50 and 00:10 are 20 minutes apart, not 1420.
  const noonOf = (m) => ((m - 720) % DAY + DAY) % DAY;
  const medNoon = median(sorted.map((e) => noonOf(e.bed)));
  const med = medNoon == null ? null : (medNoon + 720) % DAY;
  let debt = 0; // owed minutes, never negative
  const rows = [];
  for (const e of sorted) {
    const sleep = sleepMinutes(e.bed, e.wake);
    const surplus = sleep - needMin;
    let change;
    if (surplus < 0) {
      change = surplus;              // withdrawal
      debt += -surplus;
    } else {
      const repaid = Math.min(debt, Math.round(surplus * 0.5)); // half of a surplus repays
      change = repaid;
      debt -= repaid;
    }

    let interest = 0;
    if (med != null && sorted.length >= 3) {
      const drift = circularGap(e.bed, med);
      if (drift > 90) interest = Math.min(60, Math.round(((drift - 90) / 60) * 15));
    }
    debt += interest;
    rows.push({ ...e, sleep, surplus, change, interest, debtAfter: debt });
  }
  return { rows, debt, medianBed: med };
}

/** Sleep need from age band (adolescents need more than adults). */
export function needForAge(age) {
  if (age == null) return DEFAULT_NEED_MIN;
  if (age <= 13) return 600; // 10 h
  if (age <= 17) return 540; // 9 h
  if (age <= 25) return 510; // 8.5 h
  return 480; // 8 h
}

/* ---------- 2. alertness (two-process model) ---------- */

const TAU_WAKE = 18.2; // h, homeostatic rise
const TAU_SLEEP = 4.2; // h, homeostatic decay
const ACROPHASE = 16.5; // h, circadian alerting peak (approx.)

/** Circadian drive 0..1 for a clock minute. Two harmonics give the post-lunch dip. */
export function circadian(minuteOfDay) {
  const h = minuteOfDay / 60;
  const base = 0.5 * (1 + Math.cos((2 * Math.PI * (h - ACROPHASE)) / 24));
  const harm = Math.cos((4 * Math.PI * (h - ACROPHASE)) / 24); // adds the afternoon dip
  return clamp01(base - 0.07 * harm);
}

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

/**
 * Process S at time t (minutes, absolute on a day axis) for a set of sleep windows.
 * windows: [{start, end}] absolute minutes (may cross a day boundary on the axis).
 */
export function processS(t, windows, { s0 = 0.35 } = {}) {
  // integrate from the earliest window start (or 72 h back) to t in 5-min steps
  const start = Math.min(...windows.map((w) => w.start), t - 60 * 24 * 2);
  let s = s0;
  const step = 5;
  for (let x = start; x < t; x += step) {
    const asleep = windows.some((w) => x >= w.start && x < w.end);
    const dt = Math.min(step, t - x) / 60;
    if (asleep) s -= s * (dt / TAU_SLEEP);
    else s += (1 - s) * (dt / TAU_WAKE);
  }
  return clamp01(s);
}

/** Sleep windows in absolute minutes for the last `days` days from entries. */
export function windowsFor(entries, day0, days = 3) {
  const out = [];
  for (const e of entries) {
    const d = dayIndex(e.date, day0);
    if (d == null || d < -days || d > 1) continue;
    const start = d * DAY + e.bed;
    let end = d * DAY + e.wake;
    if (end <= start) end += DAY;
    out.push({ start, end });
  }
  return out;
}

export function dayIndex(dateStr, day0) {
  if (!day0) return null;
  const a = Date.parse(dateStr + "T00:00:00");
  const b = Date.parse(day0 + "T00:00:00");
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((a - b) / 86400000);
}

export function caffeineLoad(doses, t) {
  // mg remaining; one-compartment, absorption lag 30 min, half-life 5 h
  let mg = 0;
  for (const d of doses) {
    const dt = t - d.at;
    if (dt <= 30) continue;
    mg += d.mg * Math.pow(0.5, (dt - 30) / 300);
  }
  return mg;
}

/**
 * Alertness 0..100 at absolute minute t.
 * opts: { need, debtMin, doses }
 */
export function alertnessAt(t, windows, opts = {}) {
  const { debtMin = 0, doses = [], weightDebt = true } = opts;
  const s = processS(t, windows);
  let pressure = s;
  if (doses.length) {
    const load = caffeineLoad(doses, t);
    pressure = s * Math.exp(-load / 180); // adenosine antagonism, heuristic
  }
  const c = circadian(((t % DAY) + DAY) % DAY);
  const raw = 0.55 * (1 - pressure) + 0.45 * c;
  // the model's usable band is roughly 0.05..0.80, so stretch it onto the dial
  let score = 100 * ((raw - 0.05) / 0.75);
  if (weightDebt) {
    const penalty = Math.min(0.12, (Math.max(0, debtMin) / 60) * 0.008);
    score *= 1 - penalty;
  }
  return Math.max(1, Math.min(100, score));
}

/** Lowest-alertness point in a window — the "danger zone". */
export function lowestPoint(from, to, windows, opts, step = 15) {
  let best = { t: from, v: 101 };
  for (let t = from; t <= to; t += step) {
    const v = alertnessAt(t, windows, opts);
    if (v < best.v) best = { t, v };
  }
  return best;
}

/* ---------- 3. caffeine planner ---------- */

export const DRINKS = [
  { id: "americano", label: "Americano (355 ml)", mg: 150 },
  { id: "latte", label: "Milk latte (355 ml)", mg: 75 },
  { id: "energy", label: "Energy drink (250 ml)", mg: 80 },
  { id: "cola", label: "Cola (355 ml)", mg: 35 },
  { id: "tea", label: "Green tea (200 ml)", mg: 30 },
  { id: "custom", label: "Other (enter mg)", mg: 100 },
];

/** Latest minute-of-day at which a drink still leaves < threshold mg at bedtime. */
export function caffeineCurfew(bedMin, mg = 150, threshold = 50) {
  // residual at bedtime (bed may be after midnight; compare on a 48 h axis)
  for (let t = bedMin; t >= bedMin - DAY; t -= 5) {
    const dt = bedMin - t;
    const remaining = dt <= 30 ? mg : mg * Math.pow(0.5, (dt - 30) / 300);
    if (remaining < threshold) return ((t % DAY) + DAY) % DAY;
  }
  return null;
}

/* ---------- 4. repayment planner ---------- */

/**
 * plan: { debtMin, days, shiftMin (earlier bedtime/night), nap ('none'|'short'|'long'), needMin }
 * Returns nightly rows and the debt on the target morning.
 */
export function planRepayment(plan) {
  const { debtMin, days, shiftMin, nap = "none", needMin = DEFAULT_NEED_MIN } = plan;
  const napCredit = nap === "short" ? 15 : nap === "long" ? 60 : 0;
  let debt = Math.max(0, debtMin);
  const rows = [];
  for (let i = 1; i <= days; i++) {
    const extra = Math.min(shiftMin, Math.max(0, debt * 2)); // earlier bedtime is bounded
    const sleep = needMin + extra + napCredit;
    const surplus = sleep - needMin;
    const repaid = Math.min(debt, Math.round(surplus * 0.5));
    debt -= repaid;
    rows.push({ night: i, repayMin: repaid, debtAfter: Math.max(0, debt) });
  }
  return { rows, finalDebt: Math.max(0, debt) };
}
